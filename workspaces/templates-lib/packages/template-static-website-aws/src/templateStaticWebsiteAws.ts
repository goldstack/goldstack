import { wrapCli } from '@goldstack/utils-cli';
import { fatal, warn } from '@goldstack/utils-log';
import {
  type InfraAwsStaticWebsiteCliParams,
  type InvalidateCloudFrontCacheParams,
  type MissingDistributionIdBehavior,
  infraAwsStaticWebsiteCli,
  invalidateCloudFrontCache,
} from './infraAwsStaticWebsite';
import type {
  AWSStaticWebsiteConfiguration,
  AWSStaticWebsiteDeployment,
  AWSStaticWebsiteDeploymentConfiguration,
  AWSStaticWebsitePackage,
} from './types/AWSStaticWebsitePackage';

export type {
  AWSStaticWebsiteConfiguration,
  AWSStaticWebsiteDeployment,
  AWSStaticWebsiteDeploymentConfiguration,
  AWSStaticWebsitePackage,
};

import { buildCli, buildDeployCommands } from '@goldstack/utils-package';
import { PackageConfig } from '@goldstack/utils-package-config';
import { infraCommands } from '@goldstack/utils-terraform';
import yargs from 'yargs';

export type {
  InfraAwsStaticWebsiteCliParams,
  InvalidateCloudFrontCacheParams,
  MissingDistributionIdBehavior,
};
export { infraAwsStaticWebsiteCli, invalidateCloudFrontCache };

/**
 * @description Gets the deployment configuration for a given deployment name.
 * @param deploymentName - The name of the deployment.
 * @returns The deployment configuration.
 */
export const getDeploymentConfig = (deploymentName: string): AWSStaticWebsiteDeployment => {
  const packageConfig = new PackageConfig<AWSStaticWebsitePackage, AWSStaticWebsiteDeployment>({
    packagePath: './',
  });
  return packageConfig.getDeployment(deploymentName);
};

/**
 * @description Runs the CLI command for the AWS Static Website template.
 * @param args - Command line arguments.
 */
export const run = async (args: string[]): Promise<void> => {
  await wrapCli(async () => {
    const argv = await buildCli({
      // biome-ignore lint/suspicious/noTsIgnore: the tsc build does not need this suppression, but type-checked ts-node does
      // @ts-ignore TS6 resolves yargs default export as function signature only in ts-node/Next.js
      yargs,
      deployCommands: buildDeployCommands(),
      infraCommands: infraCommands(),
    })
      .help()
      .parse();
    const [, , , ...opArgs] = args;
    const packageConfig = new PackageConfig<AWSStaticWebsitePackage, AWSStaticWebsiteDeployment>({
      packagePath: './',
    });

    const config = packageConfig.getConfig();
    const command = argv._[0];

    // console.log(JSON.stringify(argv, null, 2));
    if (command === 'infra') {
      const infraOperation = argv._[1] as string;
      const deploymentName = argv.deployment;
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
        deploymentName,
        targetVersion,
        confirm,
        skipConfirmations,
        commandArgs,
        upgrade: argv.upgrade || false,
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
      const params: InfraAwsStaticWebsiteCliParams = {
        operation: 'deploy',
        deploymentName,
      };
      await infraAwsStaticWebsiteCli(config, params);
      return;
    }

    fatal(`Unknown command: ${command}`);
    throw new Error();
  });
};
