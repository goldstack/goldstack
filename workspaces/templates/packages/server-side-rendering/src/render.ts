import {
  getDeployment,
  type PartialRenderPageProps,
  type ReactPropertiesType,
  hydrate as ssrHydrate,
  renderPage as ssrRenderPage,
} from '@goldstack/template-ssr';
import type { APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import goldstackJson from './../goldstack.json';
import Wrapped from './_app';
import renderDocument from './_document';
import buildConfig from './build';
import staticFileMapperStore from './state/staticFiles.json';
import { type CacheConfig, applyCacheHeaders } from './utils/cacheHeaders';

/**
 * Props for the template's `renderPage` wrapper.
 * Includes an optional cache configuration; when omitted, the response is
 * served with `private, no-store`.
 */
export type RenderPageProps<P extends ReactPropertiesType> = PartialRenderPageProps<P> & {
  /** Cache configuration applied to the rendered response */
  cache?: CacheConfig;
};

export async function renderPage<P extends ReactPropertiesType>(
  props: RenderPageProps<P>,
): Promise<APIGatewayProxyStructuredResultV2> {
  const { cache, ...ssrProps } = props;
  const deployment = getDeployment(goldstackJson);
  const response = await ssrRenderPage({
    staticFileMapperStore,
    renderDocument,
    deployment,
    buildConfig: () => {
      return buildConfig();
    },
    ...ssrProps,
    component: Wrapped({
      Component: ssrProps.component,
    }),
  });

  return applyCacheHeaders(response, cache || { cacheType: 'private' });
}

export function hydrate(c: React.FunctionComponent<any>): void {
  ssrHydrate(Wrapped({ Component: c }));
}
