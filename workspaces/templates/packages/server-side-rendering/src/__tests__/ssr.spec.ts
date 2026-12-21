import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import getPort from 'get-port';
import React from 'react';

import { getEndpoint, startTestServer, stopTestServer } from './../module';
import { renderPage } from './../render';

jest.setTimeout(120000);

describe('Should create page', () => {
  let port: undefined | number;

  beforeAll(async () => {
    port = await getPort({ port: parseInt(process.env.TEST_SERVER_PORT || '50331') });
    await startTestServer(port);
  });

  test('Should receive response and support parameters', async () => {
    const res = await fetch(`${getEndpoint()}/`);
    const response = await res.text();
    expect(response).toContain('Hi there');
    // ensure CSS is compiled correctly and correct class names injected
    expect(response).toContain('message');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=3600, stale-while-revalidate=60',
    );
  });

  test('Should serve posts as public content', async () => {
    const res = await fetch(`${getEndpoint()}/posts`);
    const response = await res.text();
    expect(response).toContain('post1');
    expect(res.headers.get('cache-control')).toBe(
      'public, max-age=3600, stale-while-revalidate=60',
    );
  });

  test('Should serve a route without cache configuration as private by default', async () => {
    const TestPage = (): React.ReactNode => React.createElement('div', null, 'Private page');
    const event = {
      rawPath: '/private-test',
      headers: {},
    } as unknown as APIGatewayProxyEventV2;

    const response = await renderPage({
      component: TestPage,
      properties: {},
      entryPoint: __filename,
      event,
    });

    expect(response.headers?.['Cache-Control']).toBe('private, no-store');
    expect(response.headers?.['Vary']).toBeUndefined();
  });

  afterAll(async () => {
    await stopTestServer();
  });
});
