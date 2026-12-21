import { addCacheHeaders, applyCacheHeaders, getCacheHeaders } from './../utils/cacheHeaders';

describe('cacheHeaders', () => {
  describe('getCacheHeaders', () => {
    test('returns public cache headers with stale-while-revalidate', () => {
      expect(getCacheHeaders('public', 3600, 60)).toEqual({
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=60',
        Vary: 'Accept-Encoding',
      });
    });

    test('returns public cache headers without stale-while-revalidate', () => {
      expect(getCacheHeaders('public', 300, 0)).toEqual({
        'Cache-Control': 'public, max-age=300',
        Vary: 'Accept-Encoding',
      });
    });

    test('returns private cache headers', () => {
      expect(getCacheHeaders('private')).toEqual({
        'Cache-Control': 'private, no-store',
      });
    });
  });

  describe('applyCacheHeaders', () => {
    test('applies the configured cache headers when Cache-Control is absent', () => {
      const response = {
        statusCode: 200,
        headers: {
          'Content-Type': 'text/html',
        },
        body: 'ok',
      };

      const result = applyCacheHeaders(response, { cacheType: 'private' });

      expect(result.headers).toEqual({
        'Content-Type': 'text/html',
        'Cache-Control': 'private, no-store',
      });
      expect(response.headers).toEqual({
        'Content-Type': 'text/html',
      });
    });

    test('leaves an existing Cache-Control header untouched', () => {
      const response = {
        statusCode: 200,
        headers: {
          'Content-Type': 'text/html',
          'Cache-Control': 'public, max-age=10',
        },
        body: 'ok',
      };

      const result = applyCacheHeaders(response, { cacheType: 'private' });

      expect(result.headers).toEqual({
        'Content-Type': 'text/html',
        'Cache-Control': 'public, max-age=10',
      });
    });
  });

  describe('addCacheHeaders', () => {
    test('overwrites Cache-Control and keeps other headers', () => {
      const response = {
        statusCode: 200,
        headers: {
          'Cache-Control': 'private, no-store',
          'X-Custom': 'value',
        },
        body: 'ok',
      };

      const result = addCacheHeaders(response, { cacheType: 'public', maxAge: 3600 });

      expect(result.headers).toEqual({
        'X-Custom': 'value',
        'Content-Type': 'text/html',
        'Cache-Control': 'public, max-age=3600, stale-while-revalidate=60',
        Vary: 'Accept-Encoding',
      });
      expect(response.headers).toEqual({
        'Cache-Control': 'private, no-store',
        'X-Custom': 'value',
      });
    });
  });
});
