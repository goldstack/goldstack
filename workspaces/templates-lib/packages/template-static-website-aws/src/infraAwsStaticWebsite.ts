import { readDeploymentState } from '@goldstack/infra';
import { getAWSUser } from '@goldstack/infra-aws';
import { awsCli } from '@goldstack/utils-aws-cli';
import { fatal, info, warn } from '@goldstack/utils-log';
import { upload } from '@goldstack/utils-s3-deployment';
import { assertDirectoryExists } from '@goldstack/utils-sh';
import { terraformAwsCli } from '@goldstack/utils-terraform-aws';
import path from 'path';
import type {
  AWSStaticWebsiteDeployment,
  AWSStaticWebsitePackage,
} from './types/AWSStaticWebsitePackage';

/**
 * @description Parameters for AWS Static Website CLI operations.
 */
export interface InfraAwsStaticWebsiteCliParams {
  /** The operation to perform, such as 'deploy' or 'plan'. */
  operation: string;
  /** The name of the deployment. */
  deploymentName: string;
  /** Optional target version for upgrades. */
  targetVersion?: string;
  /** Optional confirmation flag. */
  confirm?: boolean;
  /** Optional flag to skip confirmations. */
  skipConfirmations?: boolean;
  /** Optional additional command arguments. */
  commandArgs?: string[];
  /** Whether `terraform init` should upgrade providers to the latest allowed versions. */
  upgrade?: boolean;
}

/**
 * Controls what happens when the CloudFront distribution ID is missing from Terraform state.
 */
export type MissingDistributionIdBehavior = 'warn' | 'error';

/**
 * Parameters for invalidating the CloudFront cache of a static website deployment.
 */
export interface InvalidateCloudFrontCacheParams {
  /** The name of the deployment whose Terraform state holds the distribution ID. */
  deploymentName: string;
  /** The AWS user to use when calling the CloudFront API. */
  awsUser: string;
  /** The AWS region used for the CloudFront API call. */
  awsRegion: string;
  /** Whether a missing `website_cdn_root_id` should warn and skip, or throw an error. */
  missingDistributionIdBehavior: MissingDistributionIdBehavior;
}

/**
 * Invalidates the CloudFront cache for a static website deployment.
 * @param params - The deployment and behavior to use for invalidation.
 */
export const invalidateCloudFrontCache = async (
  params: InvalidateCloudFrontCacheParams,
): Promise<void> => {
  const deploymentState = readDeploymentState('./', params.deploymentName);
  const distributionId = deploymentState.terraform?.website_cdn_root_id?.value;

  if (!distributionId) {
    if (params.missingDistributionIdBehavior === 'error') {
      throw new Error(
        `Could not find website_cdn_root_id in Terraform state for deployment '${params.deploymentName}'. Cannot invalidate CloudFront cache.`,
      );
    }
    warn(
      'Could not find website_cdn_root_id in Terraform state. Skipping CloudFront invalidation.',
    );
    return;
  }

  const user = await getAWSUser(params.awsUser);
  info(`Invalidating CloudFront cache for distribution ${distributionId}`);

  await awsCli({
    args: [
      'cloudfront',
      'create-invalidation',
      '--distribution-id',
      distributionId,
      '--paths',
      '/*',
    ],
    credentials: user,
    region: params.awsRegion,
    options: { silent: false },
  });
};

/**
 * @description Retrieves the deployment configuration by name from the package config.
 * @param config - The AWS Static Website package configuration.
 * @param args - Command line arguments containing the deployment name.
 * @returns The deployment configuration.
 */
const getDeployment = (
  config: AWSStaticWebsitePackage,
  args: string[],
): AWSStaticWebsiteDeployment => {
  if (args.length < 1) {
    fatal('Please specify the name of the deployment.');
  }
  const name = args[0];

  const deployment = config.deployments.find((deployment) => deployment.name === name);

  if (!deployment) {
    fatal(`Cannot find configuration for deployment '${name}''`);
    throw new Error('Cannot parse configuration.');
  }

  return deployment;
};

/**
 * @description Deploys the static website artifacts to AWS S3.
 * @param config - The AWS Static Website package configuration.
 * @param args - Command line arguments.
 */
export const deploy = async (config: AWSStaticWebsitePackage, args: string[]): Promise<void> => {
  const deployment = getDeployment(config, args);

  const webDistDir = path.resolve('./webDist');
  assertDirectoryExists(webDistDir, 'Cannot upload website artifacts.');
  await upload({
    userName: deployment.awsUser,
    bucket: `${deployment.configuration.websiteDomain}-root`,
    region: deployment.awsRegion,
    bucketPath: '/',
    localPath: webDistDir,
  });

  await invalidateCloudFrontCache({
    deploymentName: deployment.name,
    awsUser: deployment.awsUser,
    awsRegion: deployment.awsRegion,
    missingDistributionIdBehavior: 'warn',
  });
};

/**
 * @description Main CLI handler for AWS Static Website infrastructure operations.
 * @param config - The AWS Static Website package configuration.
 * @param params - CLI parameters.
 */
export const infraAwsStaticWebsiteCli = async (
  config: AWSStaticWebsitePackage,
  params: InfraAwsStaticWebsiteCliParams,
): Promise<void> => {
  if (params.operation === 'deploy') {
    await deploy(config, [params.deploymentName]);
    return;
  }

  await terraformAwsCli({
    infraOperation: params.operation,
    deploymentName: params.deploymentName,
    targetVersion: params.targetVersion,
    confirm: params.confirm,
    commandArguments: params.commandArgs,
    upgrade: params.upgrade,
    ignoreMissingDeployments: false,
    skipConfirmations: params.skipConfirmations ?? false,
    options: undefined,
  });
};
