import { info } from '@goldstack/utils-log';
import { readPackageConfigFromDir } from '@goldstack/utils-package';
import assert from 'assert';
import axios from 'axios';
import type { RunTestParams, TemplateTest } from '../types/TemplateTest';
import { retryOperation } from './Utils';

export class AssertSsrCachingTest implements TemplateTest {
  getName(): string {
    return 'assert-ssr-caching';
  }
  async runTest(params: RunTestParams): Promise<void> {
    const packageConfig = readPackageConfigFromDir(params.packageDir);

    for (const deployment of packageConfig.deployments) {
      const baseUrl = `https://${deployment.configuration.domain}`;
      info(`Asserting SSR caching for ${deployment.name} at ${baseUrl}`);

      await retryOperation(
        async () => {
          for (const attempt of [1, 2]) {
            const response = await axios.get<string>(`${baseUrl}/`, {
              validateStatus: () => true,
              responseType: 'text',
            });
            assert(
              response.status === 200,
              `Expected 200 for ${baseUrl}/ on request ${attempt} but got ${response.status}`,
            );
            const xCache = String(response.headers['x-cache'] ?? '');
            assert(
              !/^(hit|refreshhit)/i.test(xCache),
              `Expected dynamic response from ${baseUrl}/ not to be served from CloudFront cache on request ${attempt}, but x-cache was '${xCache}'`,
            );
            assert(
              response.data.includes('<html'),
              `Expected dynamic response from ${baseUrl}/ to contain '<html' on request ${attempt}, but body was '${response.data.slice(0, 200)}'`,
            );
          }

          const compressedResponse = await axios.get(`${baseUrl}/_goldstack/static/404.html`, {
            headers: { 'Accept-Encoding': 'gzip, br' },
            decompress: false,
            responseType: 'arraybuffer',
            validateStatus: () => true,
          });
          assert(
            compressedResponse.status === 200,
            `Expected 200 for ${baseUrl}/_goldstack/static/404.html but got ${compressedResponse.status}`,
          );
          const contentEncoding = compressedResponse.headers['content-encoding'];
          assert(
            typeof contentEncoding === 'string' && contentEncoding.length > 0,
            `Expected content-encoding header for compressed static response from ${baseUrl}/_goldstack/static/404.html, but it was missing`,
          );
        },
        10000,
        6 * 15, // 15 min
      );
    }
  }
}
