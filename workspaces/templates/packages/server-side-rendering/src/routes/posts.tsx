import type { SSRHandler } from '@goldstack/template-ssr';
import React from 'react';
import { hydrate, renderPage } from './../render';

const Posts = (props: { posts: string[] }): React.ReactNode => {
  return (
    <>
      <p>Posts:</p>
      {props.posts.map((p, idx) => (
        <div key={idx}>{p}</div>
      ))}
    </>
  );
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export const handler: SSRHandler = async (event, _context) => {
  return renderPage({
    component: Posts,
    appendToHead: '<title>Posts</title>',
    properties: {
      posts: ['post1', 'post2', 'post3', 'posts4'],
    },

    entryPoint: __filename,
    event: event,
    cache: { cacheType: 'public', maxAge: 3600 },
  });
};

hydrate(Posts);

export default Posts;
