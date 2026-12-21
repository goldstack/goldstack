import { info } from '@goldstack/utils-log';
import { readPackageConfigFromDir } from '@goldstack/utils-package';
import { read } from '@goldstack/utils-sh';
import assert from 'assert';
import axios from 'axios';
import { randomBytes } from 'crypto';
import { join } from 'path';
import type { RunTestParams, TemplateTest } from '../types/TemplateTest';
import { retryOperation } from './Utils';

async function getText(url: string): Promise<{ status: number; data: string }> {
  const resp = await axios.get<string>(url, {
    validateStatus: () => true,
    responseType: 'text',
  });
  return { status: resp.status, data: resp.data };
}

export class AssertSsrFilesTest implements TemplateTest {
  getName(): string {
    return 'assert-ssr-files';
  }
  async runTest(params: RunTestParams): Promise<void> {
    const packageConfig = readPackageConfigFromDir(params.packageDir);
    const notFoundPage = read(join(params.packageDir, 'public/404.html'));

    for (const deployment of packageConfig.deployments) {
      const baseUrl = `https://${deployment.configuration.domain}`;
      info(`Asserting SSR files deployed for ${deployment.name} at ${baseUrl}`);

      // in case there are delays with DNS resolution and CloudFront propagation
      await retryOperation(
        async () => {
          const public404 = await getText(`${baseUrl}/_goldstack/public/404.html`);
          assert(
            public404.status === 200,
            `Expected 200 for /_goldstack/public/404.html but got ${public404.status} (${baseUrl})`,
          );
          assert(
            public404.data === notFoundPage,
            `Expected /_goldstack/public/404.html to equal public/404.html (${baseUrl})`,
          );

          const sunrise = await getText(`${baseUrl}/_goldstack/static/sunrise.jpg`);
          assert(
            sunrise.status === 200,
            `Expected 200 for /_goldstack/static/sunrise.jpg but got ${sunrise.status} (${baseUrl})`,
          );

          for (const file of ['/favicon.ico', '/site.webmanifest', '/android-chrome-192x192.png']) {
            const resp = await getText(`${baseUrl}${file}`);
            assert(
              resp.status === 200,
              `Expected 200 for ${file} but got ${resp.status} (${baseUrl})`,
            );
          }

          // use new random names on each retry because CloudFront caches error responses
          const random = randomBytes(8).toString('hex');

          const missingStatic = await getText(`${baseUrl}/_goldstack/static/missing-${random}.txt`);
          assert(
            missingStatic.status === 404,
            `Expected 404 for missing static key but got ${missingStatic.status} (${baseUrl})`,
          );
          assert(
            missingStatic.data === notFoundPage,
            `Expected missing static key response to equal public/404.html (${baseUrl})`,
          );

          const missingRoute = await getText(`${baseUrl}/missing-route-${random}`);
          assert(
            missingRoute.status === 404,
            `Expected 404 for missing route but got ${missingRoute.status} (${baseUrl})`,
          );
          assert(
            missingRoute.data === notFoundPage,
            `Expected missing route response to equal public/404.html (${baseUrl})`,
          );
        },
        10000,
        6 * 15, // 15 min
      );
    }
  }
}
