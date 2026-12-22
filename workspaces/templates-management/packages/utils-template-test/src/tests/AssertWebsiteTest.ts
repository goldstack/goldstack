import { info } from '@goldstack/utils-log';
import { readPackageConfigFromDir } from '@goldstack/utils-package';
import assert from 'assert';
import axios, { type AxiosResponse } from 'axios';
import type { RunTestParams, TemplateTest } from '../types/TemplateTest';
import { retryOperation } from './Utils';

const HTML_CACHE_CONTROL = 'public,max-age=0,s-maxage=86400,must-revalidate';
const STATIC_CACHE_CONTROL = 'public,max-age=31536000,immutable';

export const assertWebsiteAvailable = async (url: string): Promise<void> => {
  const resp = await axios.get(url);
  assert(
    resp.status === 200 || resp.status === 304,
    `HTTP call to website resulted in non success response code: ${resp.status} ${resp.statusText} (${url})`,
  );
};

function assertCacheControl(response: AxiosResponse, expected: string, url: string): void {
  const header = response.headers['cache-control'];
  assert(
    typeof header === 'string' && header.length > 0,
    `Expected Cache-Control header '${expected}' for ${url}, but header was missing`,
  );
  const actualDirectives = new Set(
    header
      .toLowerCase()
      .split(',')
      .map((directive: string) => directive.trim()),
  );
  for (const expectedDirective of expected.split(',')) {
    assert(
      actualDirectives.has(expectedDirective.toLowerCase()),
      `Expected Cache-Control '${expected}' for ${url}, but got '${header}'`,
    );
  }
}

function findFirstStaticAssetUrl(html: string, baseUrl: string): string {
  const match = html.match(/(?:https?:\/\/[^"'\s>]+)?\/_next\/static\/[^"'\s<>\\]+/);
  assert(match, `Could not find a /_next/static asset URL in the HTML of ${baseUrl}`);
  if (match[0].startsWith('http://') || match[0].startsWith('https://')) {
    return match[0];
  }
  return new URL(match[0], baseUrl).toString();
}

export class AssertWebsiteTest implements TemplateTest {
  getName(): string {
    return 'assert-website';
  }
  async runTest(params: RunTestParams): Promise<void> {
    const packageConfig = readPackageConfigFromDir(params.packageDir);

    for (const deployment of packageConfig.deployments) {
      info(
        'Asserting website deployed for ' +
          deployment.name +
          ' deployed to ' +
          deployment.configuration.websiteDomain,
      );

      const websiteUrl = `https://${deployment.configuration.websiteDomain}/`;
      await retryOperation(
        async () => {
          const rootResponse = await axios.get<string>(websiteUrl);
          assert(
            rootResponse.status === 200 || rootResponse.status === 304,
            `HTTP call to website resulted in non success response code: ${rootResponse.status} ${rootResponse.statusText} (${websiteUrl})`,
          );
          assertCacheControl(rootResponse, HTML_CACHE_CONTROL, websiteUrl);

          const staticAssetUrl = findFirstStaticAssetUrl(rootResponse.data, websiteUrl);
          const staticResponse = await axios.get(staticAssetUrl);
          assert(
            staticResponse.status === 200 || staticResponse.status === 304,
            `HTTP call to static asset resulted in non success response code: ${staticResponse.status} ${staticResponse.statusText} (${staticAssetUrl})`,
          );
          assertCacheControl(staticResponse, STATIC_CACHE_CONTROL, staticAssetUrl);

          const cachedRootResponse = await axios.get<string>(websiteUrl);
          const xCache = String(cachedRootResponse.headers['x-cache'] ?? '');
          assert(
            xCache.toLowerCase().includes('hit'),
            `Expected second GET ${websiteUrl} to return x-cache: Hit, but got '${xCache}'`,
          );

          const compressedResponse = await axios.get(websiteUrl, {
            headers: { 'Accept-Encoding': 'gzip, br' },
            decompress: false,
            responseType: 'arraybuffer',
          });
          const contentEncoding = compressedResponse.headers['content-encoding'];
          assert(
            typeof contentEncoding === 'string' && contentEncoding.length > 0,
            `Expected content-encoding header for compressed response from ${websiteUrl}, but it was missing`,
          );
        },
        10000,
        6 * 15, // 15 min
      );
    }
  }
}
