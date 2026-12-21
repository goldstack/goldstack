import type { AWSDeployment } from '@goldstack/infra-aws';
import type { LambdaApiDeploymentConfiguration } from '@goldstack/utils-aws-lambda';
import { upload } from '@goldstack/utils-s3-deployment';
import path from 'path';

export interface DeployToS3Params {
  configuration: LambdaApiDeploymentConfiguration;
  deployment: AWSDeployment;
  staticFilesBucket: string;
  packageRootFolder: string;
}
export const deployToS3 = async (params: DeployToS3Params): Promise<void> => {
  await Promise.all([
    // CloudFront serves public files both from a subdirectory and from the root
    // using origins that point to this location
    upload({
      bucket: params.staticFilesBucket,
      bucketPath: '/_goldstack/public',
      localPath: path.join(params.packageRootFolder, 'public/'),
      region: params.deployment.awsRegion,
      userName: params.deployment.awsUser,
    }),
    upload({
      bucket: params.staticFilesBucket,
      bucketPath: '/_goldstack/static',
      localPath: path.join(params.packageRootFolder, 'static/'),
      cacheControl: 'max-age=31536000,immutable,public',
      region: params.deployment.awsRegion,
      userName: params.deployment.awsUser,
      skipDelete: true, // we want to keep static files in place
    }),
  ]);
};
