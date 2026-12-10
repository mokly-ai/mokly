# Repository Preview Deployments

Status: The preview still builds the example catalogue. [Milestone 3 of the one mockup catalogue plan](../../plans/one-mockup-catalogue.md#milestone-3-move-the-design-mockups) makes it build the root configuration.

## Deployment Contract

`.github/workflows/preview.yml` deploys a browsable copy of the catalogue of
the root `mokly.config.json`, every product design, to the direct-upload
Cloudflare Pages project `mokabook`. A `main` push updates the production
deployment at `https://mokabook.pages.dev`. Same-repository pull requests,
except Release Please pull requests, deploy to a stable `pr-<number>` branch
alias and receive one updated sticky comment with the deployment result, URL,
commit, and workflow run. Fork pull requests never receive Cloudflare
credentials or write-capable execution.

Decision: the preview builds the root configuration, so that the preview of a
pull request shows every product design. A preview of the example catalogue
was rejected, because the example holds only the demo screens that Mokly's
product tests use.

A preview job installs dependencies, builds Mokly with `npm run build`, and
builds the root configuration with `mokly build` into an output directory under
`.context/`, outside every root of the catalogue and ignored by Git. The `main` job builds the current catalogue. A pull request job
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
Cleanup failures keep the deployment and report why rather than hiding the
failure. Superseded runs for the same `main` ref or pull request are cancelled.
The workflow pins Node 24.21.0 and npm 11.21.0, uses immutable action commit
hashes, and deploys with the lockfile-pinned Wrangler. The
[dependency security contract](./dependency-security.md) owns the audit gate
and exact tooling pins, including their update conditions.
