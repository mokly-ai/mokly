# Cloud Builds

Status: Milestone 8 of the Bun package manager plan (`plans/bun-package-manager-support.md#milestone-8-pin-move-and-cause-removal-private`) removes the `unsupported-lockfile` cause from the runner and the stored builds. Milestone 8 of the commit-keyed viewer plan (`plans/commit-keyed-viewer.md#milestone-8-commit-list-and-the-build-behind-the-first-open-server`) in `mokly-ai/mokly-cloud` adds the `open` trigger.

A cloud build publishes a catalogue without the consumer's CI. When a push or
pull request reaches an installation-linked project, Mokly Cloud schedules a
build that checks out the head SHA in a one-shot sandbox, runs the consumer's
own `mokly publish`, and uploads through the unchanged
[upload exchange](./publication-upload-exchange.md) with a build-scoped token.
CLI uploads remain available alongside builds. This page holds the rules of
the lifecycle that the app, the viewer and the API contract meet. The
[runner](./cloud-build-runner.md) owns the steps that a consumer sees, and the
[build API](./cloud-build-api.md) owns the REST surface. Cloud build
scheduling (`docs/protocol/cloud/cloud-build-scheduling.md`) holds the rules
that only the server meets.

## Availability And Eligibility

Builds are **configured** when the deployment turns them on. An unconfigured
deployment schedules no build. A member read of an installation-linked
project reports `buildsAvailable: false`. A build request receives
`builds-unavailable`. CI publication remains available.

A project **can build** when builds are configured and the
[repository access rule](./github-app.md#repository-access) holds for the
project. Creation with `repositoryId` establishes the repository link. A
project without a repository link never can build. It has no builds, GitHub
check or pull request details. `buildsAvailable` reports exactly this
predicate. A provider outage does not change that predicate.
[`repositoryConnected`](./github-app.md#repository-access) reports
the repository part of this predicate, without the build configuration.
A build also publishes only while the project's `publishingAllowed` capability
of [Platform model](./platform-model.md#roles) holds. A public project permits
publishing, as does a private project of a Team workspace. No plan sets a
build count or a build-minute quota. The same
two-running-build limit (`docs/protocol/cloud/cloud-build-lifecycle.md#claims-leases-and-retries`)
applies on every plan. Per-plan build limits were rejected because billing
defines no usage limit.

A build publishes the catalogue that the project's config path names, a JSON
configuration file. The [runner](./cloud-build-runner.md#steps)
defines the Mokly version, the platform and the clean checkout that a build
needs.

Automatic builds starts on for new projects linked to GitHub. A project without
a repository link starts with it off and cannot turn it on. Requested builds
and Re-run require build availability but do not depend on Automatic builds.

A **reference** is a branch of the bound repository, or an open pull request
whose head and base repositories are both the project's bound repository.
A pull request with either repository elsewhere, or whose head repository
is gone, never builds until an approval flow exists. The
[fork fact](./viewer-read-model.md#pull-requests--listpullrequests) makes this
eligibility rule available to reference readers.

A closed or merged pull request receives no new build. A build already queued
or running when it closed keeps running and can publish; closing the pull
request does not cancel or supersede it.

## Triggers

| Trigger (`trigger`)   | Reference and head                                | Comparison base               |
| --------------------- | ------------------------------------------------- | ----------------------------- |
| `push`                | Default branch; reconciled current tip            | None (current-only)           |
| `pull-request`        | Pull request; reconciled head SHA and head branch | Pull request base branch      |
| `setup`               | Default branch at project creation; stored tip    | None                          |
| `request` (branch)    | Named branch; stored tip                          | Default branch, or none on it |
| `request` (pull req.) | Named pull request; stored head                   | Pull request base branch      |
| `rerun`               | The re-run build's reference, head and base       | As that build                 |
| `open`                | A view sandbox's reference; the commit it opens   | As `request`                  |

`push` fires for a push to the repository's stored default branch that leaves
a tip (tag refs and deletions never build). `pull-request` fires only for the
`opened`, `reopened` and `synchronize` actions. Both use the head the handler
has just reconciled from GitHub, never the payload's, so a delayed delivery
cannot build an old head. Both require automatic builds on. `setup` runs when
an installation-linked project with automatic builds on is created: after the
project commits, and before the create request is answered, the API reads the
default branch tip through the installation and schedules; a provider failure
schedules nothing and never fails the creation.

`open` builds a commit that a project reader opens before it has a ready
publication, so that its next open needs no sandbox. It fires when the
[view sandbox start route](./view-sandboxes.md#routes) answers for a commit
with no ready publication: the pinned commit, or the head of the reference.
The commit must be the observed head of the reference or in its
[commit list](./viewer-history.md#the-commit-list), so that an anonymous
reader of a public project cannot build any SHA. A project gets at most one
`open` build of each commit, ever, and none while a build of that commit is
active or after one failed or timed out. It does not depend on Automatic
builds and posts no GitHub check. A reference that gets no view sandbox gets
no `open` build. Decision: a build behind the first open, rather than a view
sandbox at each open, because a stored render needs no sandbox (Cal,
2026-12-23).

Every trigger schedules only for a project that can build and whose
`publishingAllowed` holds, and never when a
ready publication exists for `(project, head SHA, config path)` or an active
(`queued` or `running`) build exists for `(project, head SHA)`. Automatic,
`setup`, `rerun` and `open` triggers skip silently; requests are refused as the
[build API](./cloud-build-api.md#requestbuild) defines. A request never
schedules or supersedes with a head older than the newest recorded one.

## Build Record

| State        | Meaning                                                | Next states                                                             |
| ------------ | ------------------------------------------------------ | ----------------------------------------------------------------------- |
| `queued`     | Waiting to start                                       | `running`, `superseded`, `cancelled`, `failed`                          |
| `running`    | One attempt runs                                       | `queued`, `published`, `failed`, `timed-out`, `superseded`, `cancelled` |
| `published`  | Its attempt's upload committed or replayed a ready one | None                                                                    |
| `failed`     | A consumer failure, a plan refusal or Mokly's failure  | None                                                                    |
| `timed-out`  | A step exceeded its absolute or idle budget            | None                                                                    |
| `superseded` | A newer head on the same reference replaced it         | None                                                                    |
| `cancelled`  | An authorized caller cancelled it                      | None                                                                    |

Failure causes are typed. `exit`, `upload-rejected`,
`unsupported-mokly-version` and `output-limit` end `failed` and are the
consumer's to fix; `deadline` and `idle` end `timed-out`; `plan-required` ends
`failed` and is the workspace's plan; `infrastructure` and
`repository-unavailable` end `failed` and are Mokly's. `uncommitted-changes`
ends `failed` and is the consumer's to fix. No `stale-generated-output` cause
exists, because the CLI has no `build-stale` code. A
failure's `step` is `checkout`, `install` or `publish`, or null when no step
was running.

## Supersession And Cancellation

A branch build's reference is `(project, branch)` with no pull request; a pull
request build's is `(project, pull_request)`. Scheduling a `push`,
`pull-request`, `setup` or `request` build supersedes every queued build, and
every running build whose upload has not committed, of the same reference with
a different head, except an `open` build; `supersededBy` names the new
build. A `rerun` and an `open` build supersede nothing.

[cancelBuild](./cloud-build-api.md#cancelbuild) cancels a queued build, or a
running build whose upload has not committed. Any other build is returned
unchanged, because it is terminal or its upload already committed.
