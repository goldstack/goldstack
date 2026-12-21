[!embed](./../shared/getting-started-project.md)

[!embed](./../shared/getting-started-infrastructure.md)

Note that your website will not work yet. It first needs to be deployed as per instructions below.

[!embed](./../shared/getting-started-deployment.md)

You should now be able to access your website. The domain under which the website is deployed is configured in `goldstack.json` under `"deployments[*].domain"`.

### Development

The entry point for defining new pages and routes is in `src/routes`. The easiest way to get started is to modify or add new pages routes to the server by adding new folders and files. The template will automatically update the infrastructure configuration for the new routes defined, such as adding routes to the API Gateway or defining new Lambda functions.

There are a few things to keep in mind when defining new endpoints:

#### Defining Pages

When defining a new page in the `src/routes` folder by adding a new TypeScript, the following template needs to be followed:

```typescript
import React, { useState } from 'react';
import { SSRHandler } from '@goldstack/template-ssr';

import { renderPage, hydrate } from './../render';
import styles from './$index.module.css';

const Index = (props: { message: string }): React.ReactNode => {
  return (
    <>
      <div className="m-12">{props.message}</div>
    </>
  );
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const handler: ProxyHandler = async (event, context) => {
  return renderPage({
    component: Index,
    properties: {
      message: 'Hi there',
    },
    entryPoint: __filename,
    event: event,
  });
};

hydrate(Index);

export default Index;
```

Note the file should have the `.tsx` extension.

#### Caching

Server-rendered responses from `renderPage` default to `Cache-Control: private, no-store`. Nothing is stored by browsers or shared caches, which is safest for personalized pages. Private responses do not include a `Vary` header because they must not be stored.

Routes that are safe to cache opt in by passing a `cache` configuration to `renderPage`:

```typescript
return renderPage({
  component: Index,
  properties: {
    message: 'Hi there',
  },
  entryPoint: __filename,
  event,
  cache: { cacheType: 'public', maxAge: 3600 },
});
```

This produces `Cache-Control: public, max-age=3600, stale-while-revalidate=60` and `Vary: Accept-Encoding`. Set `staleWhileRevalidate: 0` to omit the `stale-while-revalidate` directive (the default is 60 seconds).

The cache configuration is only applied when the response does not already have a `Cache-Control` header. Hand-written endpoints that do not call `renderPage`, such as `src/routes/robots.txt.ts`, set their own headers; they can use `addCacheHeaders(response, { cacheType: 'public', maxAge: 86400 })` from `src/utils/cacheHeaders.ts`, which always sets (and overwrites) the `Cache-Control` header. Endpoints that call the `renderPage` function from `@goldstack/template-ssr` or `@goldstack/template-ssr-server` directly instead of `src/render.ts` receive no default cache headers.

Note that `public` does not mean the response is cached at the CloudFront edge. CloudFront only honors these headers when the distribution's cache policy is configured to respect the origin's `Cache-Control` headers. With the current SSR distribution (`CachingOptimized`, minimum TTL 1s), CloudFront overrides `private, no-store` and caches responses at the edge; the private default only provides a real privacy guarantee once the SSR distribution stops edge-caching dynamic responses.

#### Defining API Endpoints

It is also possible to define API endpoints that do not include SSR.

See the following example that defines a file `[id].ts`.

Note the `/* esbuild-ignore ui */` at the beginning of the file. We should add this to any file that should
not be included in the client bundle.

```typescript
/* esbuild-ignore ui */

import {
  Handler,
  APIGatewayProxyEventV2,
  APIGatewayProxyResultV2,
} from 'aws-lambda';

type ProxyHandler = Handler<APIGatewayProxyEventV2, APIGatewayProxyResultV2>;

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const handler: ProxyHandler = async (event, context) => {
  const id = event.pathParameters?.['id'] || 'not specified';

  return {
    statusCode: 201,
    body: JSON.stringify({
      message: `Accessing order [${id}]`,
    }),
  };
};
```

Note that endpoints that do not require SSR, can have the extension `.ts`.

#### Defining Routes

Routes are defined through the names of folders and source folders within the `src/routes` folder. There are a few rules to keep in mind:

- **Basic Routing**: The names of files is used for the names of resources. For instance, `src/routes/page.tsx` will available under `mypage.com/page`.
- **Subfolders**: Names of folders will be used in the path to resources. For instance, `src/routes/group/page.tsx` will be available under `mypage.com/group/page`.
- **Indices**: For defining a route that matches `/` within a folder (or the root of the website), a source file with the name `$index.tsx` can be defined. For instance, `src/routes/group/$index.tsx` will be available under `api.com/group/`.
- **Default Fallback**: To define a fallback that is called when no route is matched, define a source file with the name `$default.tsx`. There should only be one `$default.tsx` file in the API. This will match all paths that are not covered by other routes.
- **Path Parameters**: Parameters in path are supported using the syntax `{name}`. For instance, `src/user/{name}.tsx` will make the parameter `name` available in the endpoint. Parameters are also supported as folder names.
- **Greedy Paths**: If a parameter should match multiple resource levels, it can be defined as follows `{greedy+}`. For instance `src/group/{greedy+}.tsx` will match `mypage.com/group/1` and `mypage.com/group/some/path` and all other paths under `group/`.

#### Static Resources

Files placed in the following folders will be served as static files for the website:

- `public/`
- `static/`

Files placed in the `static/` folder will automatically be configured to be cached indefinitely by the CloudFront CDN.

Select resources from the `public/` folder will also be served at the root of the website, such as `favicon.ico`.

For details, please check the CloudFront configuration in `infra/aws/cloudfront.ts`.

#### Updating Infrastructure

Note that after defining a new route, the infrastructure will need to be updated using `yarn infra up [deployment name]`. This is because new or changed routes will require changes to the API Gateway and/or the Lambda functions that are defined.

#### Writing Tests

The Goldstack template for this module contains an example of an integration test for the API. Test are easy to write and very fast to run by utilising a [custom Express.js server](https://github.com/goldstack/goldstack/tree/8645bbe9d450acc3b41da2c4cd75db3afc2e8e5b/workspaces/templates-lib/packages/utils-aws-http-api-local). It is also very cheap to create instances of the API on AWS infrastructure; thus more sophisticated setups can run tests directly against the API deployed on AWS.

Here an example for a local test ([`ssr.spec.ts`](https://github.com/goldstack/goldstack/blob/master/workspaces/templates/packages/server-side-rendering/src/__tests__/ssr.spec.ts)):

```typescript
import getPort from 'get-port';
import fetch from 'node-fetch';

import { startTestServer, stopTestServer, getEndpoint } from './../module';

jest.setTimeout(120000);

describe('Should create page', () => {
  let port: undefined | number = undefined;

  beforeAll(async () => {
    port = await getPort({ port: parseInt(process.env.TEST_SERVER_PORT || '50331') });
    await startTestServer(port);
  });

  test('Should receive response and support parameters', async () => {
    const res = await fetch(`${getEndpoint()}/`);
    const response = await res.text();
    expect(response).toContain('Hi there');
    // ensure CSS is compiled correctly and correct class names injected
    expect(response).toContain('-message-');
  });

  afterAll(async () => {
    await stopTestServer();
  });
});
```

It is also possible to test the React pages directly for asserting client-side behaviour. These tests need to follow a specific naming pattern: `[testname].uispec.tsx` or `[testname].uispect.ts`. The tests against the API instead should use the suffix `[testname].spec.ts[x]`.

This is required since Jest needs to load different test environment for client-side and server-side tests.

See below an example for a client-side test ([`$index.uispec.tsx`](https://github.com/goldstack/goldstack/blob/master/workspaces/templates/packages/server-side-rendering/src/__tests__/%24index.uispec.tsx)):

```typescript
import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import Index from '../routes/$index';

describe('Render tests', () => {
  it('Should render component', () => {
    render(<Index message="run test"></Index>);

    expect(screen.getByText('run test', { exact: false })).toBeVisible();
  });
});
```

#### Best Practices

- **Keep Lambdas Lightweight**: This template will package Lambdas only with the code that they require. Aim to minimise the number of dependencies that are imported into each handler function. The smaller the Lambda functions are, the less noticeable cold starts will be. Cold starts using Lambdas packaged by this module can be as low as 150 ms (with almost all of that time spent on AWS getting the basic infrastructure for the Lambda up and running).
- **Think RESTful**: This module is not limited to server-side rendering. You can also defined backend APIs. For developing APIs it is advisable to develop APIs in a RESTful way. For a reference on best practices, see [RESTful web API design by Microsoft](https://docs.microsoft.com/en-us/azure/architecture/best-practices/api-design).
