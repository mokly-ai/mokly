# Site Deployment

This is the deployment sub-contract of [Site delivery](./site-delivery.md).
The maintainer steps that create the Pages project, attach the production
domain and verify the legacy redirects are in the
[deployment runbook](../../ops/deploy.md#public-site).

## Deployment

Site jobs run only when `MKC_CLOUD_CUTOVER_ENABLED` is `true`.

- Pushes to `main` deploy the built site to the production branch `main` of
  the direct-upload Cloudflare Pages project `mokly-site`. `SITE_ORIGIN` is
  `https://<MKC_DOMAIN>`. Missing inputs fail before build.
- Site preview jobs use `pull_request_target` for pull requests into `main`.
  The event uses the workflow definition from `main`.
  Fork PRs and Release Please PRs skip preview build, deploy, and cleanup.
  Release Please PRs have a head branch starting with `release-please--` or
  a label containing `autorelease:`.
- Open, synchronize, and reopen events build the PR head commit with
  `SITE_ORIGIN` set to `https://pr-<number>.mokly-site.pages.dev`. The build
  job has read-only repository access. It passes no secrets to its steps
  and uses no dependency cache. It publishes the built files as an artifact.
- The PR deploy job uses the `main` checkout. It accepts only static files
  from the build artifact and deploys them to `pr-<number>`. A failed build
  skips the deploy and reports its failure in the PR comment.
- Build and deploy jobs use pinned Node and npm versions and install
  dependencies from the lockfile of their checkout. Deploy jobs use the npm
  workspace's installed Wrangler with no registry fallback. The deployed
  `_headers` file emits the wildcard CORS response and the other headers that
  [Site delivery](./site-delivery.md#output) defines. Actions use the same
  immutable pins as CI and the catalogue preview workflow.
- The production deploy, PR deploy, and cleanup jobs use the GitHub Actions
  environment `cloudflare-pages`, which allows deployments from `main` only.
  The Pages token is stored only as the environment secret
  `CLOUDFLARE_PAGES_API_TOKEN`. The validation, deploy, and cleanup steps
  receive the token and the repository variable `CLOUDFLARE_ACCOUNT_ID`.
  Missing credentials fail deployment with an error annotation.
- One bot-authored sticky comment marked `<!-- mokly-site -->` reports the
  latest run status, target alias URL, PR head commit and workflow run, including
  failures. Its only app outcome line has the exact form
  `Open the app for this pull request: https://pr-<number>.preview.<MKC_DOMAIN>/sign-in`.
  The catalogue comment is separate. Closing an eligible PR marks this
  comment inactive even if cleanup fails. The close job updates an existing
  comment only.
- The close job checks out `main` and lists every page of deployments. It
  deletes only deployments on that PR's `pr-<number>` branch. Missing
  credentials, a transport, HTTP, API or parse failure while listing, and a
  malformed page count all report the deployments as retained and delete
  nothing. A page that does not parse completely contributes no deletions. A
  failed delete is reported as a warning and as retained and does not stop the
  other deletions.
- Concurrency group `site-<PR number or ref>` cancels superseded runs, including
  an open-PR deploy when the close event arrives, independently of the catalogue.

The production domain is attached to the Pages project by a maintainer. The
release process is: merge to `main`, the workflow deploys, and the deployed
site shows the changelog from the installed Mokly package. There is no
separate site version.

The legacy `getmokly.com` zone is operator-managed in the Cloudflare
dashboard, outside Terraform. Both `getmokly.com` and `www.getmokly.com`
return a `301` to `https://mokly.ai` with the original path and query string
preserved. The redirect is a Cloudflare zone redirect rule rather than a Pages
`_redirects` entry, because Pages redirect sources cannot select an incoming
hostname.
