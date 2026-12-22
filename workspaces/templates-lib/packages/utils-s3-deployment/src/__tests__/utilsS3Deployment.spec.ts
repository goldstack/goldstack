import { buildS3SyncArgs } from '../utilsS3Deployment';

describe('buildS3SyncArgs', () => {
  it('builds a plain sync command', () => {
    expect(buildS3SyncArgs({ dest: 's3://bucket/' })).toEqual(['s3', 'sync', '.', 's3://bucket/']);
  });

  it('adds the cache control option', () => {
    expect(
      buildS3SyncArgs({
        dest: 's3://bucket/',
        cacheControl: 'public,max-age=31536000,immutable',
      }),
    ).toEqual([
      's3',
      'sync',
      '--cache-control',
      'public,max-age=31536000,immutable',
      '.',
      's3://bucket/',
    ]);
  });

  it('preserves the order of include and exclude filters', () => {
    expect(
      buildS3SyncArgs({
        dest: 's3://bucket/',
        cacheControl: 'public,max-age=0,s-maxage=86400,must-revalidate',
        filters: [
          { exclude: '*' },
          { include: '*.html' },
          { exclude: 'private/**' },
          { include: 'public/**' },
        ],
      }),
    ).toEqual([
      's3',
      'sync',
      '--cache-control',
      'public,max-age=0,s-maxage=86400,must-revalidate',
      '--exclude',
      '*',
      '--include',
      '*.html',
      '--exclude',
      'private/**',
      '--include',
      'public/**',
      '.',
      's3://bucket/',
    ]);
  });

  it('appends the delete option and keeps filters', () => {
    expect(
      buildS3SyncArgs({
        dest: 's3://bucket/',
        filters: [{ exclude: '*' }, { include: '*.html' }],
        delete: true,
      }),
    ).toEqual([
      's3',
      'sync',
      '--exclude',
      '*',
      '--include',
      '*.html',
      '.',
      's3://bucket/',
      '--delete',
    ]);
  });
});
