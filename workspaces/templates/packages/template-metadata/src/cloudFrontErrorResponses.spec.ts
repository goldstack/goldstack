import fs from 'fs';
import path from 'path';

interface CloudFrontDistribution {
  name: string;
  tfFile: string;
}

const TEMPLATE_DISTRIBUTIONS: CloudFrontDistribution[] = [
  {
    name: 'static-website-aws',
    tfFile: '../../static-website-aws/infra/aws/root.tf',
  },
  {
    name: 'app-nextjs',
    tfFile: '../../app-nextjs/infra/aws/root.tf',
  },
  {
    name: 'app-nextjs-bootstrap',
    tfFile: '../../app-nextjs-bootstrap/infra/aws/root.tf',
  },
  {
    name: 'app-nextjs-tailwind',
    tfFile: '../../app-nextjs-tailwind/infra/aws/root.tf',
  },
  {
    name: 'server-side-rendering',
    tfFile: '../../server-side-rendering/infra/aws/cloudfront.tf',
  },
];

const INSTANCE_DISTRIBUTIONS: CloudFrontDistribution[] = [
  {
    name: 'docs-cdn',
    tfFile: '../../../../docs/packages/cdn/infra/aws/root.tf',
  },
  {
    name: 'docs-docs-main',
    tfFile: '../../../../docs/packages/docs-main/infra/aws/root.tf',
  },
  {
    name: 'apps-goldstack-home',
    tfFile: '../../../../apps/packages/goldstack-home/infra/aws/root.tf',
  },
];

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

function readDistributionFile(relativePath: string): string {
  return fs.readFileSync(path.resolve(__dirname, relativePath), 'utf8');
}

function getErrorResponseMappings(source: string): Set<string> {
  const mappings = new Set<string>();
  for (const block of extractBlocks(source, 'custom_error_response')) {
    const errorCode = block.match(/\berror_code\s*=\s*(\d+)/);
    const responseCode = block.match(/\bresponse_code\s*=\s*(\d+)/);
    if (errorCode && responseCode) {
      mappings.add(`${errorCode[1]}->${responseCode[1]}`);
    }
  }
  return mappings;
}

describe.each(TEMPLATE_DISTRIBUTIONS)(
  'template $name CloudFront 404 error responses',
  (distribution) => {
    it('maps both 403 and 404 errors to a 404 response', () => {
      const source = readDistributionFile(distribution.tfFile);
      const mappings = getErrorResponseMappings(source);

      expect(mappings).toContain('403->404');
      expect(mappings).toContain('404->404');
    });
  },
);

describe.each(INSTANCE_DISTRIBUTIONS)(
  'instance $name CloudFront 404 error responses',
  (distribution) => {
    it('maps both 403 and 404 errors to a 404 response', () => {
      const source = readDistributionFile(distribution.tfFile);
      const mappings = getErrorResponseMappings(source);

      expect(mappings).toContain('403->404');
      expect(mappings).toContain('404->404');
    });
  },
);
