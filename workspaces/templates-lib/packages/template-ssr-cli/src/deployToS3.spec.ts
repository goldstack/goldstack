import type { AWSDeployment } from '@goldstack/infra-aws';
import type { LambdaApiDeploymentConfiguration } from '@goldstack/utils-aws-lambda';
import type { S3UploadParams } from '@goldstack/utils-s3-deployment';
import { upload } from '@goldstack/utils-s3-deployment';
import path from 'path';
import { deployToS3 } from './deployToS3';

jest.mock('@goldstack/utils-s3-deployment', () => ({
  upload: jest.fn(),
}));

describe('deployToS3', () => {
  it('uploads public and static files to the static bucket only', async () => {
    const uploadMock = upload as jest.MockedFunction<typeof upload>;
    uploadMock.mockResolvedValue();

    await deployToS3({
      configuration: {
        apiDomain: 'api.example.com',
        hostedZoneDomain: 'example.com',
        lambdas: {},
      } as LambdaApiDeploymentConfiguration,
      deployment: {
        name: 'prod',
        configuration: {},
        awsRegion: 'us-west-2',
        awsUser: 'goldstack-dev',
      } as AWSDeployment,
      staticFilesBucket: 'static-files-bucket',
      packageRootFolder: '/package/root',
    });

    const uploads: S3UploadParams[] = uploadMock.mock.calls.map(([params]) => params);
    expect(uploads).toHaveLength(2);
    expect(uploads).toEqual([
      {
        bucket: 'static-files-bucket',
        bucketPath: '/_goldstack/public',
        localPath: path.join('/package/root', 'public/'),
        region: 'us-west-2',
        userName: 'goldstack-dev',
      },
      {
        bucket: 'static-files-bucket',
        bucketPath: '/_goldstack/static',
        localPath: path.join('/package/root', 'static/'),
        cacheControl: 'max-age=31536000,immutable,public',
        region: 'us-west-2',
        userName: 'goldstack-dev',
        skipDelete: true,
      },
    ]);
    expect(uploads.some((params) => params.bucketPath === '/')).toEqual(false);
  });
});
