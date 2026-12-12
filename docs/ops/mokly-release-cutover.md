# Mokly Release Cutover

This runbook covers a Mokly change that changes a format that the receiver or
the viewer reads. The cloud uses the workspace Mokly packages, so the Deploy
run of the merge commit deploys such a change; no package release or pin bump
is involved. The runbook holds the cutover to catalogue index 11 and entry
detail 5, the frame upgrade, and the earlier 0.18 format cutover from 0.14.
[Deployment](./deploy.md) holds the publish proof commands.

## Index 11 Cutover

This cutover keeps every account, project and publication. It needs no
database reset, and the cloud converts no stored publication.

1. Let the Deploy run of the merge commit deploy the API, the catalogue
   server and the app. From then on the receiver accepts only catalogue index
   11, and the app's viewer reads only entry detail 5.
2. Merge the
   [desktop release pull request](../protocol/cloud/desktop-distribution.md#release-pull-requests)
   that holds the merge commit. The shell ships the app's export inside its
   package, so an installed shell reads catalogue index 11 and entry detail 5
   only after it updates to this release. Until then, it opens the viewer's
   version error for each new publication.
3. Until the first release that writes index 11 ships, expect every upload
   from a released CLI to fail with HTTP 426 `upload-unsupported-version`.
   An upload whose plan the old receiver accepted gets the same 426 at
   completion, and its attempt closes with `unsupported-version`. A cloud
   build with such a CLI settles as rejected. The required publish smoke
   chooses its CLI as
   [Live smoke](../protocol/cloud/mokly-fixture-regeneration.md#live-smoke) says.
4. Keep the ready publications from before the deploy as history. Their links
   open the viewer's version error. Their `listScreens` answers 503
   `operation-unavailable`, so the Share panel hides its Screen group. A
   rerequest of their GitHub check gives the neutral result. A new upload of
   the same commit returns the old publication, so a branch gets a readable
   catalogue only from a new commit.
5. After the first release that writes index 11 ships, raise the build
   runner's `MIN_MOKLY_VERSION` to that release, with its recovery texts, in a
   change of its own.
6. Publish a new commit of each active branch, the dogfood catalogue
   included, with that release.
7. Record the preview capture again with
   `infra/scripts/record-catalogue-capture.py` against that release.
8. Run the [publish proof](./deploy.md#publish-proof) with that release, and
   record it.

## Frame Upgrade

1. Deploy the app, the API and the catalogue server from `main`. With that
   deploy, every stored publication gets the new frame probe at
   `mokly-viewer/client/frame-probe.js`. See
   [catalogue hosting](../protocol/cloud/catalogue-hosting.md#frame-probe).
2. Run the [publish proof](./deploy.md#publish-proof).

A frame upgrade leaves the upload envelope, index and entry detail formats
intact. It needs no database reset or republication. If the deploy also
changes the index or entry detail format, also follow the cutover of that
format, such as the [index 11 cutover](#index-11-cutover). Under the
[Mokly Changes](../protocol/cloud/mokly-artifact-compatibility.md#mokly-changes)
decision, stored publications keep their original format. An installed desktop
shell with an older adapter needs a release that speaks the served probe's wire
version.

After the deploy, the app opens a stored publication only when it reads the
index version and the entry detail version of that publication. The
[version boundary](../protocol/cloud/mokly-artifact-compatibility.md#version-boundary)
names the versions that the app and the receiver read. The
[format list](../protocol/mokly-format-versions.md#version-inventory) defines
each format and its version. Every other stored publication shows the
[version failure card](../protocol/cloud/viewer-host.md#version-failure).

Element inspection needs no new publication, because the catalogue server
serves the probe of its own deploy, and that probe reports the element layers
of each page. A catalogue on another host uses the probe of the CLI that built
it and follows the
[earlier probe rules](../protocol/mokly-frame-probe-wire.md#earlier-probes).

A stored publication that shows the card needs a new publication. These recovery rules apply:

- A stored publication keeps its bytes and its address, under the
  [publication policy](../protocol/cloud/retention.md#publication-policy).
  So its address still shows the card, also after **Reload**.
- Only a commit with no ready publication for the same project and config
  path gives a new publication, under the
  [idempotency rules](../protocol/cloud/publication-ingest.md#idempotency-and-concurrent-uploads).
  A run for a commit that has one prints
  `Mokly catalogue already published for this commit` and returns the old
  publication. When the old publication still shows the card, publish a
  new commit of the same branch.
- The new publication moves the branch address and the pull request address
  to it, under
  [entry and resolution](../protocol/cloud/viewer-address-state.md#entry-and-resolution).
  Readers of an older address open it from History or **View latest**.

The steps below apply only to environments that still need the earlier
0.18 format cutover from 0.14. Republish with the workspace CLI after that
cutover.

## Order

Run these steps in order after the change merges.

1. Deploy the API and the app before any job publishes with 0.18.0 or later. The
   normal Deploy run of the merge commit does this. A receiver from before the
   cutover answers HTTP 426 `upload-unsupported-version` to envelope 3. The new
   receiver answers 426 to each envelope and index version that the
   [version boundary](../protocol/cloud/mokly-artifact-compatibility.md#version-boundary)
   does not accept.
2. Reset each stable environment with
   `gh workflow run deploy.yml --ref main -f reset=true`, as
   [Promotion and infrastructure ownership](./deploy.md#promotion-and-infrastructure-ownership)
   defines. It recreates main-preview first, and production only when
   `MKC_PRODUCTION_ENABLED=true`.
   Stored 0.14.0 publications are not converted, because the 0.18.0 viewer
   cannot render them. A migration that deletes only
   publication rows and a reader for stored 0.14.0 reviews were rejected for
   the same reason.
3. Republish the dogfood catalogue in each reset environment. Sign up again,
   then create the workspace, the `mokly-ai/mokly-cloud` project with config
   path `mokly.config.json` and a publishing token through the app.
   Do not use SQL fixtures or seed migrations. Set `PROJECT_ID`
   and `MKC_API_ORIGIN` as the [publish proof](./deploy.md#publish-proof)
   does. Keep the token in a mode-0600 file outside the checkout. After
   `npm ci` and `npm run build` in a clean checkout of the merge commit, which
   build the workspace CLI and its host native package, run:

   ```sh
   export MOKLY_ENDPOINT="${MKC_API_ORIGIN:?}/v1/projects/${PROJECT_ID:?}/publications"
   export MOKLY_TOKEN="$(cat /secure/dogfood-publish-token)"
   node_modules/.bin/mokly publish --strict --config mokly.config.json \
     --repository github.com/mokly-ai/mokly-cloud --no-changes
   unset MOKLY_TOKEN
   ```

4. Recreate every labelled PR preview that was created before the merge, once
   its branch contains the cutover. Its seed project keeps the old config path,
   so the seed fails with a mismatch until the preview is new.
   Remove the `preview` label, wait for cleanup, and add the label again; the
   new namespace seeds an empty database. Each cycle issues a new catalogue
   certificate, so respect the
   [certificate limits](./preview-costs.md).
5. Run the preview proof on the next labelled PR: its capture, seed and
   **Sample project** must pass. A capture-job change takes effect only after
   it merges, because `pull_request_target` runs the workflow from `main`.
   Later format-changing PRs preview themselves with their own tools, as
   [format changes](../protocol/cloud/preview-capture.md#format-changes) defines.
6. Run the [publish proof](./deploy.md#publish-proof) and record it.
7. Follow the [gzip Blob rollout](./publish-smoke.md#gzip-blob-rollout),
   because the CLI sends gzip Blob bodies when the Plan lists gzip.

## Clean Checkout

Use a clean committed checkout for capture and the deployed proof. On
`git-uncommitted`, commit, stash or ignore the named changes. A build output
directory must be ignored, and the error names the `.gitignore` rule to add.
The canonical tree follows
[output ownership](../protocol/cloud/repository-generated-files.md).
Do not use an override or publish uncommitted source. The CLI refuses before
Plan. A base whose sources fail the current validation makes Changes
unavailable, which preview capture rejects.
