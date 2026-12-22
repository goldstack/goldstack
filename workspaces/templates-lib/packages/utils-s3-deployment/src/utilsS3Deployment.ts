import { getAWSUser } from '@goldstack/infra-aws';
import { awsCli } from '@goldstack/utils-aws-cli';
import { logger } from '@goldstack/utils-cli';
import { resolve } from 'path';

/**
 * A single ordered filter passed to `aws s3 sync`.
 */
export interface S3UploadFilter {
  /** Include files matching this pattern. */
  include?: string;
  /** Exclude files matching this pattern. */
  exclude?: string;
}

export interface S3UploadParams {
  userName: string;
  region: string;
  localPath: string;
  bucket: string;
  bucketPath: string;
  skipDelete?: boolean;
  cacheControl?: string;
  /** Ordered filters applied to files included in the upload. */
  filters?: S3UploadFilter[];
}

/**
 * Parameters for building the arguments passed to `aws s3 sync`.
 */
export interface BuildS3SyncArgsParams {
  /** Destination S3 URI, for example `s3://my-bucket/`. */
  dest: string;
  /** Optional `Cache-Control` header value to apply to uploaded objects. */
  cacheControl?: string;
  /** Ordered include and exclude filters. */
  filters?: S3UploadFilter[];
  /** Whether to delete files in the destination that do not exist locally. */
  delete?: boolean;
}

/**
 * Builds the arguments for `aws s3 sync`, preserving filter order.
 * @param params - The sync parameters.
 * @returns The argument list without the `aws` executable name.
 */
export const buildS3SyncArgs = (params: BuildS3SyncArgsParams): string[] => {
  const args = ['s3', 'sync'];
  if (params.cacheControl) {
    args.push('--cache-control', params.cacheControl);
  }
  for (const filter of params.filters ?? []) {
    if (filter.include !== undefined) {
      args.push('--include', filter.include);
    }
    if (filter.exclude !== undefined) {
      args.push('--exclude', filter.exclude);
    }
  }
  args.push('.', params.dest);
  if (params.delete) {
    args.push('--delete');
  }
  return args;
};

export const upload = async (params: S3UploadParams): Promise<void> => {
  const user = await getAWSUser(params.userName);

  const dest = `s3://${params.bucket}${params.bucketPath}`;
  const source = resolve(params.localPath);

  logger().info(
    {
      source,
      dest,
    },
    'Uploading to S3 using the AWS CLI',
  );

  // command run twice, once without and once with delete to ensure that
  // users will not try to request files that no longer exist
  // during the upload process
  // see https://github.com/aws/aws-cli/issues/1417
  await awsCli({
    args: buildS3SyncArgs({
      dest,
      cacheControl: params.cacheControl,
      filters: params.filters,
    }),
    workDir: source,
    credentials: user,
    region: params.region,
    options: { silent: true },
  });
  if (!params.skipDelete) {
    await awsCli({
      args: buildS3SyncArgs({
        dest,
        cacheControl: params.cacheControl,
        filters: params.filters,
        delete: true,
      }),
      workDir: source,
      credentials: user,
      region: params.region,
      options: { silent: true },
    });
  }
};
