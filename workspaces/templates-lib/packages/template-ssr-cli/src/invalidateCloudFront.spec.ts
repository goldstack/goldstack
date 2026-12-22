import { buildInvalidateCloudFrontArgs } from './invalidateCloudFront';

describe('buildInvalidateCloudFrontArgs', () => {
  it('builds arguments for invalidating all paths of a distribution', () => {
    expect(buildInvalidateCloudFrontArgs('E1234567890ABC')).toEqual([
      'cloudfront',
      'create-invalidation',
      '--distribution-id',
      'E1234567890ABC',
      '--paths',
      '/*',
    ]);
  });
});
