# Cloud Serves The Current Frame Probe

Status: Active. On branch `calummoore/mokly-desktop-preview-error-13rm`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

The desktop shell 0.4.1 shows "This preview could not be loaded." in each screen frame of a catalogue that `@mokly/mokly` 0.23.0 or earlier published. The shell serves the viewer from `mokly-app://desktop`. Each published page loads the frame probe from `/mokly-viewer/client/frame-probe.js`, and the catalogue server returns the copy that the project's CLI uploaded. Probes older than 0.24.0 accept only an HTTP(S) host, so they never answer the shell. On 2026-12-02 the owner reported this for the Conductive catalogue, which pins 0.23.0.

The frame probe is one self-contained script of at most 13,312 bytes, with no imports. Every other part of a page that the probe reads is data: the rendered HTML with its range markers, the inert `template[data-mokly-frame-probe]` JSON, and the link index attributes. The format of that data has not changed since #286. The cloud already runs its own workspace `@mokly/viewer` and ignores the uploaded shell bundle. So the cloud can serve its own probe too.

Decision (2026-12-02, user, option B): the catalogue server answers the probe path of each publication with the probe of its own workspace build. The alternatives were A, upgrade each project and publish again, and C, load the viewer in the desktop shell from the hosted HTTPS app. The reason: only the script went out of date, and a probe fix then reaches every publication with the next deploy and without a republish.

This change does not touch `mokly serve`, the static build, or React hosts outside the cloud. There the CLI serves the probe that it built. The viewer keeps its rules for earlier probes, because those hosts still serve them.

Design calls, each mine, 2026-12-02:

- The server substitutes the probe only when the publication indexes `mokly-viewer/client/frame-probe.js` and the lookup returns status 200. A publication without that file keeps its 404. Authorization, the private rules and the cache rules stay as they are. Reason: the publication still says whether its pages use a probe, and access control stays in one path.
- The immutable `__blobs/{hash}/mokly-viewer/client/frame-probe.js` URL keeps the exact uploaded bytes. Reason: a blob URL promises the bytes of its hash, and it has the year-long immutable cache.
- The ETag, the length and the byte ranges of a substituted response come from the cloud's probe bytes. The `no-cache` rule of public files then reaches open pages after a deploy, because the ETag changes. The content type stays the indexed one.
- The server reads the probe file once at startup from the optional setting `MKC_FRAME_PROBE_FILE`. When the setting is absent, or the file cannot be read, the server logs one warning and serves the uploaded copies. Reason: the always-on rules prefer a warning to a failure when the output stays correct, and the uploaded copy is the current behaviour.
- The catalogue image builds `@mokly/model` and `@mokly/frame` in a Node stage, copies `frame-probe.js` into the runtime image and sets `MKC_FRAME_PROBE_FILE`. Reason: the image then holds the probe of its own commit, and `cargo build` keeps no dependency on the npm build.
- `scripts/cloud/dev-catalogue.sh` sets `MKC_FRAME_PROBE_FILE` to `packages/frame/dist/browser/frame-probe.js`. `npm run dev:cloud` builds that file first.

Decision (2026-12-03, user, review finding 3, option B): outside `MKC_ENV=development` the catalogue server stops at startup without a readable, non-empty probe file. The alternatives were A, warn and fall back everywhere, and C, fail `/_health`. The reason: a deploy without its probe would bring back the defect for older pages.

Decision (2026-12-03, user, review finding 4, option D): refuse the Mokly 0.18 page layout, which loads `inspector.js`, at upload. On 2026-12-03, after merging `origin/main`, the agent found that #646 already admits only catalogue index 10, which Mokly 0.25.0 and later write, and that the stored-index reader also rejects earlier indexes. So every upload and every stored publication that the cloud serves loads `frame-probe.js`, and a separate `inspector.js` check could never fire for a real export. Design call, mine, 2026-12-03: add no extra check; the index gate meets D. The alternatives were A, narrow the promise, B, a compatibility script, C, a layout registry, E, the current probe at `inspector.js`, and F, pinned older exports.

Shared assumption of the options: every admitted publication holds page data that the current probe reads. Its source is the code: the page data format is unchanged since #286, and the upload check admits only the listed catalogue formats. Milestone 2 checks it against the oldest admitted fixture.

Contract owners:

- [Catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md), [Mokly artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md), [catalogue delivery](../docs/protocol/cloud/catalogue-delivery.md) and [desktop app](../docs/protocol/cloud/desktop-app.md).
- The [catalogue server README](../crates/mkc-catalogue-server/README.md) and the [infra README](../infra/README.md).

Decision (2026-12-02, user, item 1 "Desktop 0.4.1 cannot talk to the current probe", option A): accept the outage now. Desktop 0.4.1 speaks frame probe wire version 4, and the probe on `main` speaks version 5 only since #642. So after the deploy, 0.4.1 shows the frame error in every cloud frame until it updates to 0.5.0 or later. The reason: the product has no users and is not live. The alternatives were B, a release-order rule, C, a probe that also answers the previous wire version, E, a probe served by the shell, F, an update message in the frame, and G, a minimum desktop version. The user chose C for the future. `plans/follow-ups/frame-probe-answers-previous-wire-version.md` holds it. The options check of item 1 is saved under `.context/cloud-serves-current-frame-probe/`.

## Milestone 1: Documentation and protocol

Depends on: none

The cloud docs state that the catalogue server serves its own probe, and they drop the republish requirement for the desktop host.

- [x] Update the route table and its rules in `docs/protocol/cloud/catalogue-hosting.md`: the probe path serves the cloud's probe for a publication that indexes it, and the blob URL stays exact. Record the decision of 2026-12-02.
- [x] Update the section "Frame Boundary" of `docs/protocol/cloud/mokly-artifact-compatibility.md`. Correct its version table, which still gives frame probe wire version 4, while `docs/protocol/mokly-format-versions.md` gives 5. The page holds 250 lines, its cap, so keep the length.
- [x] Update `docs/protocol/cloud/catalogue-delivery.md` where it names the ETag, the length or the cache of a file, if it needs the substituted response.
- [x] Update the section "Screen Frames" of `docs/protocol/cloud/desktop-app.md`: a cloud publication needs no republish to reach the shell. State that a shell whose adapter is older than the cloud probe shows the frame error until it updates.
- [x] Update `crates/mkc-catalogue-server/README.md` with the substitution and the setting `MKC_FRAME_PROBE_FILE`, and `infra/README.md` with the image stage.

## Milestone 2: Catalogue server

Depends on: 1

The server substitutes the probe. The image and the dev script supply the file.

- [x] Add the optional `frame_probe` path to `CatalogueSettings` in `crates/mkc-config/src/catalogue.rs`, read from `MKC_FRAME_PROBE_FILE`, with a config test.
- [x] Read the file once in `crates/mkc-catalogue-server/src/application.rs`. Log one warning when the setting is absent or the read fails. Pass the bytes and their `BlobHash::digest` to `PublishedCatalogue`.
- [x] In `PublishedCatalogue::serve`, substitute the probe for an indexed, non-blob, status 200 lookup of `mokly-viewer/client/frame-probe.js`. Add a memory body variant to `FileBody` and render it through the same coding and framing path.
- [x] Unit tests: substitution with ETag and length; 304 on the cloud ETag; 200 with the cloud probe for the ETag of the uploaded copy; a byte range; a private publication keeps `no-store`; a publication without the file keeps its 404; the blob URL keeps the uploaded bytes; an absent setting serves the uploaded copy.
- [x] Check that the current probe reads the page data of the oldest catalogue format that the upload check admits. Use the contract fixtures under `crates/mkc-mokly-contract/fixtures`. Result: the probe metadata reader, the marker reader and the injector are unchanged since #286, and the upload check admitted catalogue index 9 only. After the merge of #646 it admits index 10 only.
- [x] Add the Node stage to `infra/docker/mkc-catalogue-server.Dockerfile`, copy the probe and set `MKC_FRAME_PROBE_FILE`. Check `infra/scripts/smoke-images.py` and its tests. The image smoke now fetches the probe of a private publication and compares it with the image file. Add a `.dockerignore` for the image, as the app image has.
- [x] Set `MKC_FRAME_PROBE_FILE` in `scripts/cloud/dev-catalogue.sh`.
- [x] Add `plans/follow-ups/frame-probe-answers-previous-wire-version.md` for the future option C of item 1.
- [x] Update `plans/follow-ups/viewer-frames-refuse-desktop-host.md` and `plans/follow-ups/desktop-update-path-not-proven.md`: a cloud publication of any admitted CLI version now gets the current probe.

## Milestone 3: Verification, commit, review, and pull request

Depends on: 1, 2

- [ ] Run `cargo nextest run -p mkc-catalogue-server -p mkc-config`, the desktop smoke test, and the complete gate `cargo xtask check`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the deploy, open a catalogue that an earlier admitted release published in the installed desktop shell, and check that its Desktop and Mobile frames show their content, with no republish. The Conductive catalogue must first publish with `@mokly/mokly` 0.25.0 or later, because #646 admits only catalogue index 10. Use desktop 0.5.0 or later, because 0.4.1 speaks wire version 4.
