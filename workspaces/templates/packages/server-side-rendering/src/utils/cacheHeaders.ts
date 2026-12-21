/**
 * Cache header utilities for SSR routes
 * Provides dynamic cache control headers based on content type
 */

import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';

export type CacheType = 'public' | 'private';

/**
 * Cache configuration interface
 */
export interface CacheConfig {
  /** Type of caching strategy */
  cacheType: CacheType;
  /** Maximum age for public caching in seconds */
  maxAge?: number;
  /** Enable stale-while-revalidate for public content */
  staleWhileRevalidate?: number;
}

/**
 * Generates cache control headers based on cache type and configuration.
 *
 * Public responses are cacheable by browsers and shared caches and include
 * `Vary: Accept-Encoding`. Private responses are never stored, so no `Vary`
 * header is included.
 * @param cacheType - Type of caching strategy
 * @param maxAge - Maximum age in seconds for public content
 * @param staleWhileRevalidate - Time in seconds for stale content serving
 * @returns Object with cache control headers
 */
export const getCacheHeaders = (
  cacheType: CacheType,
  maxAge: number = 3600,
  staleWhileRevalidate: number = 60,
): Record<string, string> => {
  if (cacheType === 'private') {
    return {
      'Cache-Control': 'private, no-store',
    };
  }

  return {
    'Cache-Control': `public, max-age=${maxAge}${staleWhileRevalidate ? `, stale-while-revalidate=${staleWhileRevalidate}` : ''}`,
    Vary: 'Accept-Encoding',
  };
};

/**
 * Applies a cache configuration to a response only when it does not already
 * define a `Cache-Control` header.
 * @param response - Base API Gateway response
 * @param config - Cache configuration to apply
 * @returns A new response with cache headers when `Cache-Control` was absent
 */
export const applyCacheHeaders = (
  response: APIGatewayProxyStructuredResultV2,
  config: CacheConfig,
): APIGatewayProxyStructuredResultV2 => {
  const hasCacheControl =
    response.headers &&
    Object.keys(response.headers).some((name) => name.toLowerCase() === 'cache-control');

  if (hasCacheControl) {
    return response;
  }

  const cacheHeaders = getCacheHeaders(
    config.cacheType,
    config.maxAge,
    config.staleWhileRevalidate,
  );

  return {
    ...response,
    headers: {
      ...response.headers,
      ...cacheHeaders,
    },
  };
};

/**
 * Utility to add cache headers to API Gateway response.
 * Always sets the `Cache-Control` header, overwriting any existing value.
 * @param response - Base API Gateway response
 * @param config - Cache configuration to apply
 * @returns Response with cache headers added
 */
export const addCacheHeaders = (
  response: APIGatewayProxyStructuredResultV2,
  config: CacheConfig,
): APIGatewayProxyStructuredResultV2 => {
  const cacheHeaders = getCacheHeaders(
    config.cacheType,
    config.maxAge,
    config.staleWhileRevalidate,
  );
  const headers = { ...response.headers };

  for (const name of Object.keys(headers)) {
    if (name.toLowerCase() === 'cache-control') {
      delete headers[name];
    }
  }

  return {
    ...response,
    headers: {
      ...headers,
      'Content-Type': response.headers?.['Content-Type'] || 'text/html',
      ...cacheHeaders,
    },
  };
};
