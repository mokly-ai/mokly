---
title: "Publish from CI"
description: "Run the publish command from any continuous integration system."
section: "ci"
order: 2
---

## Keep the checkout clean

Publish requires a clean checkout before the build and again before upload.
Git-ignored files and Mokly's own caches and temporary files do not count.
Keep static build output ignored by Git. Publish builds in its own private
directory outside the checkout.

A build step that changes tracked files or leaves files that Git does not ignore
stops the publish. Commit source changes before the job runs. Add build
products to `.gitignore`. Use `npm ci` to install from the committed lockfile
without changing it.

## Add the publishing key

Create a project or personal API key with the `publish` scope.
Set `MOKLY_TOKEN` in the job's environment from a CI secret.
An explicit `--token` takes priority over `MOKLY_TOKEN`. When `CI` is set,
Mokly skips any saved CLI login. See [API keys](/docs/ci/project-tokens/).

## The command

Install the package and run publish in your job.

```shell
npm ci
npx --no-install mokly publish --config mokly.config.json --base origin/main
```

Mokly Cloud is the default receiver at `https://api.mokly.ai`. Mokly uses the
checkout's repository and configuration path to find the project. If several
projects match, pass `--project {workspace}/{project}` or give a project slug
that matches once.

For another receiver, set `MOKLY_ENDPOINT` or pass `--endpoint {url}`. You
can also use the full Plan URL, including any query. Mokly warns and uses
the URL if you also pass `--project`. See
[Receiver and project](/docs/cli/publish/#receiver-and-project).

## Check out enough history

Publish compares your branch with the point it shares with the base ref, so
the checkout needs the full history, not the single commit CI clones by
default. On GitHub Actions that is `fetch-depth: 0`.

Check out the pull request's head commit, not the merge commit CI creates for
you, so that the revision in the upload is the branch you are reviewing.

If you would rather not carry history at all, publish the current catalogue
alone with `--no-changes`. There is then no baseline to fetch or rebuild.

## Keep the credentials safe

Your authoring code runs during the build, so only grant upload credentials
to workflows you trust. A pull request from a fork should not receive them.

## What success prints

The counted line of a successful job is, for example,
`Published Mokly catalogue. 1 file uploaded, 266 unchanged.` or
`Published Mokly catalogue. 12 files uploaded, 255 unchanged.` It is followed
by the catalogue address when the service returns one. Plan-archive files count
as uploaded when their digest matches an ownership entry; every other entry
counts after its digest's Blob PUT is attempted. Only missing Blobs are sent, so a job publishing an unchanged
catalogue can send no Blob PUT and still succeed; it still sends the Plan
archive.
A rerun for a commit the service already published prints
`Mokly catalogue already published for this commit.` with the existing address
and also succeeds.

## What a failure tells you

The command exits non-zero with a category, so a job log says whether the
build failed, the history was missing or the service refused the upload.
Temporary failures are retried before the job fails, and rerunning the job
resumes from whatever the service already stored. The token is never printed,
and no response body or header is echoed.
