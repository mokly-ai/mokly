# CI Workflow: Cloud Frontend Jobs

This continues the [CI workflow graph](./ci-workflow.md) for the jobs and the
workflows that build the public cloud projects: the desktop app, the site, the
cloud mockups, and the API contract. It also holds the fork rules and Release
Please.

## Cloud Jobs

The CI workflow runs the [cloud suites](./ci-verification.md#cloud-suites) in
cloud jobs on GitHub-hosted `ubuntu-24.04`, under the
[runner rule](./ci-workflow.md#job-execution). The native jobs on macOS and
Windows leave out the `mkc-` crates, under the
[native rule](./ci-verification.md#gate-ownership).

Workspace checks (contracts) runs the checks of the public `mkc-` crates,
type checks, OpenAPI and its lint, fixtures, email templates, and the
toolchain pins. Desktop has a partition, which launches the shell offline.
One app partition runs the app logic tests, and one site partition runs the
whole `cloud-site` suite. Only partitions that run a browser install
Chromium. Each partition uses the shared `cargo xtask check --suite` entry
point. No job of the public workflows installs Postgres, `libpq`, Terraform,
Helm, or BuildKit.

Lighthouse runs as a separate report job. It retains failures and does not
block `Required CI`.

## Cloud Workflows

- `.github/workflows/site.yml` builds the site preview of each pull request,
  and records the close of a pull request. The private repository deploys the
  production site from the pinned public commit.
- `.github/workflows/catalogue-preview.yml` deploys the `mokabook` preview of
  the root mockup catalogue for `main`. It builds the preview for each pull
  request, and records the close of a pull request.
- `.github/workflows/pr-previews.yml` deploys the site and `mokabook`
  previews of each pull request, reports each build result in their comments,
  and removes them when the pull request closes.
- `.github/workflows/desktop-release.yml` packages and releases the desktop
  shell.
- `.github/workflows/cloud-pin-trigger.yml` starts the pin workflow of the
  private repository on each push to `main`, with no checkout. A newer push
  cancels an older start. A missing token or a failed start warns and passes,
  because the private schedule moves the pin later.

The cloud protocol docs under `docs/protocol/cloud/` define each workflow.

Desktop package and release jobs use GitHub-hosted `macos-26` for macOS
and `ubuntu-24.04` for Linux. They follow the same runner rule.

Decision: the public repository holds one fine-grained token with Actions write
on the private repository only, so that the cloud follows `main` with no delay.
Only the pin trigger reads it, in the environment `cloud-pin`, which admits only
`main`.

## Forks And Protection

Fork pull requests never get secrets, preview environments, or cloud deploy
credentials. Deploy and preview jobs run only for `main` and for pull requests
from branches of this repository. Production deploys keep their protection:
only a push to the protected `main` branch or a manual dispatch from `main`
runs them.

A pull request job that builds a preview runs the code of the pull request
with read-only contents and no secret. Before the build, it uploads a record
of the pull request number and head commit, so that a failed build still has
one. After the build, it uploads the output. When a pull request closes, a job
with no secret uploads only the record. The PR Previews workflow runs the
workflow of the default branch on `workflow_run` only, for each completed
build run. It never checks out or runs code of the pull request, and never
runs a file of an upload.

It checks each record against the run that made it and against the pull
request that the API returns. The record must name the head commit that the
run tested, and the record of an open pull request must name a pull request of
that run. While that pull request is open at that commit, a successful run
deploys its preview. The result of each other run goes to the comment of the
preview, with a link to that run. A run that stopped before its record
reports for the one pull request that GitHub lists for the run, when that
pull request is open, comes from this repository, and has the head commit of
the run. The workflow removes the previews only when the pull request is
closed, comes from this repository, and has the head commit of the record.
Any other run changes no preview. Decision: build without secrets and deploy
from a trusted workflow, because a Pages token can edit every Pages project of
the account. Rejected: the deploy in the pull request job, and the removal on
`pull_request_target`, which GitHub blocks in a public repository unless an
Actions event policy allows it.

A deploy, a removal, or a comment changes nothing when, just before the
change, the pull request no longer has the state and the head commit that the
change needs. A deploy or a removal takes its Cloudflare branch,
`pr-<number>`, from this late check of the pull request, never from the job
that unpacks the record. So that job cannot name the production branch. A
deploy publishes static files only. It removes a Pages
Function, `_worker.js` as a file or a folder, and its routes, `_routes.json`,
from the upload, with a warning for each. It keeps `_headers` and
`_redirects`. Each deploy gives Cloudflare the head commit of the pull
request.

The jobs that read the Pages token name the `cloudflare-pages` environment,
which admits only `main`, and only that environment holds the token. The job
that writes the comments reads no token. Decision: an environment holds the
token, because GitHub gives the repository secrets to each workflow that a
pull request from a branch of this repository runs. Rejected: repository
secrets.

The site previews and the production site share the Pages project
`mokly-site`, and a Pages token cannot be limited to one branch. So the token
of the preview jobs can also deploy the production site, and the environment
that admits only `main` is the only boundary. Decision: one account and one
token, with this risk accepted (2026-12-15), because each other boundary
needs a second Cloudflare account or a deploy service. Rejected: a second
Cloudflare account for the previews, a trusted deploy service that accepts
only preview uploads, and preview builds by the Cloudflare Git integration.

Every delivery job of these workflows also requires the repository to be
`mokly-ai/mokly`: the pull request preview deploys, reports, and removals,
the main `mokabook` preview, and the desktop package, release, promotion, and
tag check. In any other repository, such as a fork or a temporary copy, none
of them starts. Decision: the repository name, not a repository variable, holds
them, so that they start at the rename with no settings step. This rule adds
no approval environment.

## Release Please

Release Please covers only the published packages. It keeps the cloud
projects out of the changelog and out of the version bump.
The configuration excludes each cloud directory because Release Please matches
excluded directories only.
Shared root files, including cloud workflows, root tool configurations, and the
AGPL license text, count for the Mokly release.
Dependency pins in cloud manifests follow the coordinated Mokly version;
the cloud projects' own versions do not change.

## Related Docs

- [CI workflow graph](./ci-workflow.md)
- [CI verification](./ci-verification.md)
- [Repository layout](./repository-layout.md)
