import { readDeploymentState } from '@goldstack/infra';
import { getAWSUser } from '@goldstack/infra-aws';
import { awsCli } from '@goldstack/utils-aws-cli';
import { info, warn } from '@goldstack/utils-log';

/**
 * Parameters for invalidating the CloudFront cache of an SSR deployment.
 */
export interface InvalidateCloudFrontParams {
  /** The name of the deployment whose Terraform state holds the distribution ID. */
  deploymentName: string;
  /** The AWS user to use when calling the CloudFront API. */
  awsUser: string;
  /** The AWS region used for the CloudFront API call. */
  awsRegion: string;
}

/**
 * Builds the AWS CLI arguments for invalidating the entire CloudFront distribution.
 * @param distributionId - The CloudFront distribution ID to invalidate.
 * @returns The AWS CLI arguments for creating the invalidation.
 */
export function buildInvalidateCloudFrontArgs(distributionId: string): string[] {
  return [
    'cloudfront',
    'create-invalidation',
    '--distribution-id',
    distributionId,
    '--paths',
    '/*',
  ];
}

/**
 * Invalidates the CloudFront cache for an SSR deployment.
 * @param params - The deployment and AWS credentials to use for invalidation.
 */
export async function invalidateCloudFront(params: InvalidateCloudFrontParams): Promise<void> {
  const deploymentState = readDeploymentState('./', params.deploymentName);
  const distributionId = deploymentState.terraform?.distribution_id?.value;

  if (!distributionId) {
    warn('Could not find distribution_id in Terraform state. Skipping CloudFront invalidation.');
    return;
  }

  const user = await getAWSUser(params.awsUser);
  info(`Invalidating CloudFront cache for distribution ${distributionId}`);

  await awsCli({
    args: buildInvalidateCloudFrontArgs(distributionId),
    credentials: user,
    region: params.awsRegion,
    options: { silent: false },
  });
}
