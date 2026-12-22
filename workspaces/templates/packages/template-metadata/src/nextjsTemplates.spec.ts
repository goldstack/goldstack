import fs from 'fs';
import path from 'path';

const NEXTJS_TEMPLATES = ['app-nextjs', 'app-nextjs-bootstrap', 'app-nextjs-tailwind'];
const CACHING_OPTIMIZED_POLICY_ID = '658327ea-f89d-4fab-a63d-7e88639e58f6';
const CACHING_DISABLED_POLICY_ID = '4135ea2d-6df8-44a3-9df3-4b5a84be39ad';
const MANAGED_RESPONSE_HEADERS_POLICY_ID = 'eaab4381-ed33-4a86-88ca-d9558dc6cd63';

function extractBlocks(source: string, blockName: string): string[] {
  const blocks: string[] = [];
  const pattern = new RegExp(`\\b${blockName}\\s*\\{`, 'g');
  let match: RegExpExecArray | null = pattern.exec(source);

  while (match) {
    const start = match.index;
    let index = pattern.lastIndex;
    let depth = 1;
    let inString = false;
    let inComment = false;

    while (index < source.length && depth > 0) {
      const char = source[index];
      if (inComment) {
        if (char === '\n') {
          inComment = false;
        }
        index++;
        continue;
      }
      if (inString) {
        if (char === '\\') {
          index += 2;
          continue;
        }
        if (char === '"') {
          inString = false;
        }
        index++;
        continue;
      }
      if (char === '#') {
        inComment = true;
        index++;
        continue;
      }
      if (char === '"') {
        inString = true;
        index++;
        continue;
      }
      if (char === '{') {
        depth++;
      } else if (char === '}') {
        depth--;
      }
      index++;
    }

    blocks.push(source.slice(start, index));
    pattern.lastIndex = index;
    match = pattern.exec(source);
  }

  return blocks;
}

function readRootTf(templateName: string): string {
  const rootTfPath = path.resolve(__dirname, '../..', templateName, 'infra/aws/root.tf');
  return fs.readFileSync(rootTfPath, 'utf8');
}

describe.each(NEXTJS_TEMPLATES)('%s CloudFront cache behavior', (templateName) => {
  it('uses CachingOptimized for the default behavior', () => {
    const source = readRootTf(templateName);
    const defaultBehaviors = extractBlocks(source, 'default_cache_behavior');

    expect(defaultBehaviors).toHaveLength(1);
    expect(defaultBehaviors[0]).toContain(CACHING_OPTIMIZED_POLICY_ID);
    expect(defaultBehaviors[0]).not.toContain(CACHING_DISABLED_POLICY_ID);
  });

  it('has no index.html behavior', () => {
    const source = readRootTf(templateName);
    for (const behavior of extractBlocks(source, 'ordered_cache_behavior')) {
      expect(behavior).not.toMatch(/path_pattern\s*=\s*"index\.html"/);
    }
  });

  it('uses the managed response headers policy on every behavior', () => {
    const source = readRootTf(templateName);
    const behaviors = [
      ...extractBlocks(source, 'default_cache_behavior'),
      ...extractBlocks(source, 'ordered_cache_behavior'),
    ];

    expect(behaviors.length).toBeGreaterThan(0);
    for (const behavior of behaviors) {
      expect(behavior).toContain(
        `response_headers_policy_id = "${MANAGED_RESPONSE_HEADERS_POLICY_ID}"`,
      );
    }
  });
});
