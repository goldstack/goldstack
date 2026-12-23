import { info } from '@goldstack/utils-log';
import { readPackageConfigFromDir } from '@goldstack/utils-package';
import assert from 'assert';
import axios, { type AxiosResponse } from 'axios';
import { randomBytes } from 'crypto';
import type { RunTestParams, TemplateTest } from '../types/TemplateTest';
import { retryOperation } from './Utils';

/**
 * Parameters for asserting missing paths return the website's 404 page.
 */
export interface AssertNotFoundPageParams {
  /** Domain the website is deployed to, without protocol or path. */
  websiteDomain: string;
}

async function getText(url: string, maxRedirects?: number): Promise<AxiosResponse<string>> {
  return await axios.get<string>(url, {
    validateStatus: () => true,
    ...(maxRedirects === undefined ? {} : { maxRedirects }),
    responseType: 'text',
  });
}

function assertHtmlContentType(response: AxiosResponse<string>, url: string): void {
  const contentType = response.headers['content-type'];
  assert(
    typeof contentType === 'string' && contentType.toLowerCase().includes('text/html'),
    `Expected text/html content type for ${url} but got '${contentType}'`,
  );
}

/**
 * Asserts that missing paths on a CloudFront distribution return the site's
 * HTML 404 page rather than an S3 XML error response.
 *
 * @param params Parameters identifying the deployment to check.
 */
export const assertNotFoundPage = async (params: AssertNotFoundPageParams): Promise<void> => {
  const baseUrl = `https://${params.websiteDomain}`;

  const referenceResponse = await getText(`${baseUrl}/404.html`, 0);
  assert(
    referenceResponse.status === 200,
    `Expected 200 for /404.html but got ${referenceResponse.status} ${referenceResponse.statusText} (${baseUrl})`,
  );
  assertHtmlContentType(referenceResponse, `${baseUrl}/404.html`);
  assert(
    typeof referenceResponse.data === 'string' && referenceResponse.data.length > 0,
    `Expected /404.html to return an HTML body (${baseUrl})`,
  );

  // Use new random names on each attempt because CloudFront caches error responses.
  const random = randomBytes(8).toString('hex');

  for (const pathSuffix of [`/missing-${random}`, `/missing-${random}.png`]) {
    const url = `${baseUrl}${pathSuffix}`;
    const response = await getText(url);

    assert(
      response.status === 404,
      `Expected 404 for ${pathSuffix} but got ${response.status} ${response.statusText} (${baseUrl})`,
    );
    assertHtmlContentType(response, url);
    assert(
      response.data === referenceResponse.data,
      `Expected ${pathSuffix} response to equal /404.html (${baseUrl})`,
    );
    assert(
      !response.data.includes('<Error>') && !response.data.includes('AccessDenied'),
      `Expected ${pathSuffix} response not to contain S3 XML error content (${baseUrl})`,
    );
  }
};

export class AssertNotFoundPageTest implements TemplateTest {
  getName(): string {
    return 'assert-not-found';
  }

  async runTest(params: RunTestParams): Promise<void> {
    const packageConfig = readPackageConfigFromDir(params.packageDir);

    for (const deployment of packageConfig.deployments) {
      const websiteDomain = deployment.configuration.websiteDomain;
      info(
        'Asserting not found page deployed for ' +
          deployment.name +
          ' deployed to ' +
          websiteDomain,
      );

      await retryOperation(
        async () => {
          await assertNotFoundPage({ websiteDomain });
        },
        10000,
        90,
      );
    }
  }
}
