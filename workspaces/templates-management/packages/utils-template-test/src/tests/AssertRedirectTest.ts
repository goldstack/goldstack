import { info } from '@goldstack/utils-log';
import { readPackageConfigFromDir } from '@goldstack/utils-package';
import assert from 'assert';
import axios from 'axios';
import type { RunTestParams, TemplateTest } from '../types/TemplateTest';
import { retryOperation } from './Utils';

export class AssertRedirectTest implements TemplateTest {
  getName(): string {
    return 'assert-redirect';
  }

  async runTest(params: RunTestParams): Promise<void> {
    const packageConfig = readPackageConfigFromDir(params.packageDir);

    for (const deployment of packageConfig.deployments) {
      const redirectDomain = deployment.configuration.websiteDomainRedirect;

      if (!redirectDomain) {
        continue;
      }

      const websiteDomain = deployment.configuration.websiteDomain;
      const expectedOrigin = `https://${websiteDomain}`;
      const redirectUrl = `https://${redirectDomain}/?a=1&b=x%20y&a=2`;

      info(
        `Asserting redirect from ${redirectDomain} to ${websiteDomain} for deployment ${deployment.name}`,
      );

      await retryOperation(
        async () => {
          const resp = await axios.get(redirectUrl);
          assert(
            resp.status === 200 || resp.status === 304,
            `HTTP call to redirect ${redirectUrl} resulted in non success response code: ${resp.status} ${resp.statusText}`,
          );

          const finalUrl = resp.request.res.responseUrl as string;
          const parsedUrl = new URL(finalUrl);
          assert(
            parsedUrl.origin === expectedOrigin && parsedUrl.pathname === '/',
            `Expected redirect from ${redirectUrl} to end on ${expectedOrigin}/ but ended on ${finalUrl}`,
          );

          const aValues = parsedUrl.searchParams.getAll('a').sort();
          assert.deepStrictEqual(
            aValues,
            ['1', '2'],
            `Expected query parameter a=[1,2] in final URL ${finalUrl} but got ${JSON.stringify(aValues)}`,
          );

          const bValues = parsedUrl.searchParams.getAll('b');
          assert.deepStrictEqual(
            bValues,
            ['x y'],
            `Expected query parameter b=x y in final URL ${finalUrl} but got ${JSON.stringify(bValues)}`,
          );
        },
        10000,
        6 * 15, // 15 min
      );
    }
  }
}
