import {
  type InfraAwsStaticWebsiteCliParams,
  infraAwsStaticWebsiteCli,
  invalidateCloudFrontCache,
} from '@goldstack/template-static-website-aws';
import { wrapCli } from '@goldstack/utils-cli';
import { fatal, warn } from '@goldstack/utils-log';
import { upload } from '@goldstack/utils-s3-deployment';
import { assertDirectoryExists, mkdir, rmSafe } from '@goldstack/utils-sh';
import path from 'path';
import type { NextjsDeployment, NextjsPackage } from './types/NextJsPackage';

export type { NextjsPackage };

/** Cache-Control header for content-hashed Next.js static assets. */
export const NEXTJS_STATIC_CACHE_CONTROL = 'public,max-age=31536000,immutable';
/** Cache-Control header for exported HTML documents. */
export const NEXTJS_HTML_CACHE_CONTROL = 'public,max-age=0,s-maxage=86400,must-revalidate';
/** Cache-Control header for other files served from the site root. */
export const NEXTJS_DEFAULT_CACHE_CONTROL = 'public,max-age=3600';

import { readDeploymentState } from '@goldstack/infra';
import { buildCli, buildDeployCommands } from '@goldstack/utils-package';
import { PackageConfig } from '@goldstack/utils-package-config';
import { infraCommands } from '@goldstack/utils-terraform';
import yargs from 'yargs';
import { deployCloudFrontFunction } from './cloudFrontFunctionDeploy';
import { packageCloudFrontFunction } from './cloudFrontFunctionPackage';
import { deployEdgeLambda } from './edgeLambdaDeploy';
import { setNextjsEnvironmentVariables } from './nextjsEnvironment';
import { handlerUsesRoutesManifest, injectRoutesManifest } from './routesManifest';

export const run = async (args: string[]): Promise<void> => {
  await wrapCli(async () => {
    const cliConfig = buildCli({
      // biome-ignore lint/suspicious/noTsIgnore: the tsc build does not need this suppression, but type-checked ts-node does
      // @ts-ignore TS6 resolves yargs default export as function signature only in ts-node/Next.js
      yargs,
      deployCommands: buildDeployCommands(),
      infraCommands: infraCommands(),
    })
      .command('set-nextjs-env <deployment>', 'Set NextJs environment variables', () => {
        // biome-ignore lint/suspicious/noTsIgnore: the tsc build does not need this suppression, but type-checked ts-node does
        // @ts-ignore TS6 resolves yargs default export as function signature only in ts-node/Next.js
        return yargs.positional('deployment', {
          type: 'string',
          describe: 'Name of the deployment this command should be applied to',
          demandOption: true,
        });
      })
      .command('package-cf-function <deployment>', 'Package the CloudFront function', () => {
        // biome-ignore lint/suspicious/noTsIgnore: the tsc build does not need this suppression, but type-checked ts-node does
        // @ts-ignore TS6 resolves yargs default export as function signature only in ts-node/Next.js
        return yargs.positional('deployment', {
          type: 'string',
          describe: 'Name of the deployment this command should be applied to',
          demandOption: true,
        });
      })
      .command('deploy-cf-function <deployment>', 'Deploy the CloudFront function', () => {
        // biome-ignore lint/suspicious/noTsIgnore: the tsc build does not need this suppression, but type-checked ts-node does
        // @ts-ignore TS6 resolves yargs default export as function signature only in ts-node/Next.js
        return yargs.positional('deployment', {
          type: 'string',
          describe: 'Name of the deployment this command should be applied to',
          demandOption: true,
        });
      })
      .option('cf-function', {
        type: 'boolean',
        describe: 'Use CloudFront Functions instead of Lambda@Edge for routing',
        default: false,
      })
      .help();

    const argv = await cliConfig.parse();

    const packageConfig = new PackageConfig<NextjsPackage, NextjsDeployment>({
      packagePath: './',
    });
    const config = packageConfig.getConfig();
    const command = argv._[0];
    const [, , , ...opArgs] = args;

    if (command === 'set-nextjs-env') {
      await setNextjsEnvironmentVariables(packageConfig.getDeployment(opArgs[0]));
      return;
    }

    if (command === 'package-cf-function') {
      const deployment = packageConfig.getDeployment(opArgs[0]);
      const functionSourceDir = './src/utils/routing/';
      const functionCompiledDir = './dist/src/utils/routing/';
      const functionPackageDir = './dist/cloudFrontFunction/';
      if (handlerUsesRoutesManifest(`${functionCompiledDir}lambda.js`)) {
        await injectRoutesManifest({
          sourceDir: functionSourceDir,
          compiledDir: functionCompiledDir,
        });
      }
      await rmSafe(functionPackageDir);
      mkdir('-p', functionPackageDir);
      await packageCloudFrontFunction({
        sourceFile: `${functionCompiledDir}lambda.js`,
        destFile: `${functionPackageDir}function.js`,
      });
      return;
    }

    if (command === 'deploy-cf-function') {
      const deployment = packageConfig.getDeployment(opArgs[0]);
      const deploymentState = readDeploymentState('./', deployment.name);
      await deployCloudFrontFunction({
        deployment,
        deploymentState,
      });
      return;
    }

    if (command === 'infra') {
      const infraOperation = argv._[1] as string;
      let targetVersion: string | undefined;
      let confirm: boolean | undefined;
      let skipConfirmations: boolean | undefined;
      let commandArgs: string[] | undefined;

      if (infraOperation === 'upgrade') {
        targetVersion = argv.targetVersion;
      } else if (infraOperation === 'terraform') {
        commandArgs = opArgs.slice(2);
      } else if (infraOperation === 'destroy') {
        confirm = argv.yes;
      } else if (infraOperation === 'destroy-state' || infraOperation === 'destroy-state-bucket') {
        skipConfirmations = argv.yes;
      }

      const params: InfraAwsStaticWebsiteCliParams = {
        operation: infraOperation,
        deploymentName: argv.deployment,
        targetVersion,
        confirm,
        skipConfirmations,
        commandArgs,
      };
      await infraAwsStaticWebsiteCli(config, params);
      return;
    }

    if (command === 'deploy') {
      const deploymentName = argv.deployment;
      if (!packageConfig.hasDeployment(deploymentName)) {
        if (argv['ignore-missing-deployments']) {
          warn(
            `Deployment '${deploymentName}' does not exist. Skipping deploy due to --ignore-missing-deployments flag.`,
          );
          return;
        } else {
          throw new Error(`Cannot find configuration for deployment '${deploymentName}'`);
        }
      }
      const deployment = packageConfig.getDeployment(deploymentName);
      const webDistDir = path.resolve('./webDist');
      assertDirectoryExists(webDistDir, 'Cannot upload website artifacts.');
      const bucket = `${deployment.configuration.websiteDomain}-root`;

      await upload({
        userName: deployment.awsUser,
        bucket,
        region: deployment.awsRegion,
        bucketPath: '/',
        localPath: webDistDir,
        cacheControl: NEXTJS_STATIC_CACHE_CONTROL,
        skipDelete: true,
        filters: [{ exclude: '*' }, { include: '_next/static/**' }],
      });

      await upload({
        userName: deployment.awsUser,
        bucket,
        region: deployment.awsRegion,
        bucketPath: '/',
        localPath: webDistDir,
        cacheControl: NEXTJS_HTML_CACHE_CONTROL,
        filters: [{ exclude: '*' }, { include: '*.html' }],
      });

      await upload({
        userName: deployment.awsUser,
        bucket,
        region: deployment.awsRegion,
        bucketPath: '/',
        localPath: webDistDir,
        cacheControl: NEXTJS_DEFAULT_CACHE_CONTROL,
        filters: [{ exclude: '_next/static/**' }, { exclude: '*.html' }],
      });

      const deploymentState = readDeploymentState('./', deployment.name);

      if (argv['cf-function']) {
        await deployCloudFrontFunction({
          deployment,
          deploymentState: deploymentState,
        });
      } else {
        await deployEdgeLambda({
          deployment,
          deploymentState: deploymentState,
        });
      }

      await invalidateCloudFrontCache({
        deploymentName: deployment.name,
        awsUser: deployment.awsUser,
        awsRegion: deployment.awsRegion,
        missingDistributionIdBehavior: 'error',
      });
      return;
    }

    fatal(`Unknown command: ${command}`);
    throw new Error();
  });
};
