# Repository Preview Deployments

Status: A pull request preview still builds and deploys in one `pull_request` job that holds the Pages token. [Milestone 3](../../plans/app-on-cloudflare.md#milestone-3-pr-pages-deploys-run-no-pr-code-with-the-token) splits it into a build job without the token and a deploy job from `main`.

## Deployment Contract

`.github/workflows/preview.yml` deploys a browsable copy of the example
catalogue under `examples/basic` to the direct-upload Cloudflare Pages project
`mokabook`. A `main` push updates the production deployment at
`https://mokabook.pages.dev`. Same-repository pull requests, except Release
Please pull requests, deploy to a stable `pr-<number>` branch alias and receive
one updated sticky comment with the deployment result, URL, commit, and
workflow run. Fork pull requests never receive Cloudflare credentials or
write-capable execution.

A pull request preview runs on `pull_request_target` in two jobs. The build
job checks out the pull request head and builds without a secret, a GitHub
environment, or a dependency cache. It uploads the static output as an
artifact. The deploy job runs in the `cloudflare-pages` GitHub environment,
which only `main` may use. It checks out `main`, downloads the artifact, and
deploys it with the Wrangler that `main` pins. It rejects an artifact that
holds anything other than plain files, or that holds a `_worker.js`, so no
pull request code runs as a Pages Function.

The Pages token is a secret of the `cloudflare-pages` environment only. The
`main` push job, the deploy job and the close job read it, and each of them
runs code from `main`. No job that runs pull request code holds the token.
Decision: a build job without the token inside a `pull_request` workflow was
rejected, because GitHub runs the pull request's own workflow file, so a pull
request that edits the workflow could still read the token.

A preview job installs dependencies, builds Mokly with `npm run build`, and
builds the example with `mokly build` into an output directory under
`.context/`, outside the example root and ignored by Git. The `main` job builds the current catalogue. The pull request build job
builds with `--base origin/main`, so the preview includes Changes against the
branch point; the job resolves `origin/main` from its full-history checkout.
The [static build contract](./mokly-export.md) owns the command, its options,
its output transaction, and the static site it writes. Cloudflare Pages serves
`view/<path>/index.html` for the canonical `/view/<path>/` URLs without
rewrites, and static HTML artifacts keep Cloudflare's extensionless aliases
under the [artifact path contract](./mokly-artifact-paths.md). The deployed
shell browses without live updates or live prop editing, under the
[shell delivery contract](./mokly-shell-delivery.md).

With a base, the [comparison contract](./mokly-comparison.md) owns the
published comparison, and the [Changes contract](./mokly-changes.md) owns its
interaction and snapshot rules. A base that fails validation leaves Changes
unavailable while the current content still deploys. Missing history fails
the build.

A build failure deploys nothing, and the last deployment stays live. Output
replacement follows the [static build safety rules](./mokly-export-safety.md).

Closing a same-repository pull request marks its sticky comment inactive and
attempts to delete all Cloudflare deployments carrying that PR branch alias.
The close job checks out `main` and runs in the `cloudflare-pages` environment.
Cleanup failures keep the deployment and report why rather than hiding the
failure. Superseded runs for the same `main` ref or pull request are cancelled.
The workflow pins Node 24.21.0 and npm 11.21.0, uses immutable action commit
hashes, and deploys with the lockfile-pinned Wrangler. The
[dependency security contract](./dependency-security.md) owns the audit gate
and exact tooling pins, including their update conditions.
