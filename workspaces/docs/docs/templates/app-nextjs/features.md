### Configured for TypeScript

Use [TypeScript](https://www.typescriptlang.org/) in your project. Configured to use a [TypeScript monorepo](https://maxrohde.com/2021/11/20/the-ultimate-guide-to-typescript-monorepos/) to easily combine front-end and back-end code in one repository.

### Jest and React Testing Library

Test the components and pages in your Next.js project using [Jest](https://jestjs.io/) and [React Testing Library](https://testing-library.com/docs/react-testing-library/intro/).

![React Testing Library](https://cdn.goldstack.party/img/202203/bootstrap-styling.png)

### Ready for Deployment to AWS.

Scalable AWS infrastructure defined in Terraform; all content served through the powerful CloudFront CDN and stored in S3 at very low costs. See this [blog article](https://maxrohde.com/2022/01/22/deploy-serverless-next-js-to-aws-with-terraform-1-1/) for more information about the infrastructure setup.

### Caching and Cache Invalidation

Next.js deployments set `Cache-Control` headers per file type when uploading the static export to S3:

*   `_next/static/**` (content-hashed assets): `Cache-Control: public,max-age=31536000,immutable`. Previous hashed assets are kept during deployment so cached HTML never references a deleted file.
*   `*.html`: `Cache-Control: public,max-age=0,s-maxage=86400,must-revalidate`. Browsers revalidate on each request, while CloudFront can cache the HTML at the edge for up to 24 hours.
*   All other files (favicons, manifests, images, `robots.txt`, and similar): `Cache-Control: public,max-age=3600`.

The CloudFront default cache behavior uses the managed `CachingOptimized` policy so HTML is cached at the edge and served compressed, with the managed response headers policy applied to every behavior. During `yarn deploy`, the routing CloudFront Function or Lambda@Edge is updated first, and a `/*` CloudFront invalidation is created last. If the deployment state does not contain `website_cdn_root_id`, the Next.js deployment fails instead of leaving stale HTML cached at the edge.

Existing deployments created from older template versions are not changed automatically. After upgrading Terraform so the default behavior uses `CachingOptimized`, the new headers and invalidation take effect on the next deployment.

