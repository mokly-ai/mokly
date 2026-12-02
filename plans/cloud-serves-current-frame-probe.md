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

The options check of item 1 is saved under `.context/cloud-serves-current-frame-probe/`.

Shared assumption of the options: every admitted publication holds page data that the current probe reads. Its source is the code: the page data format is unchanged since #286, and the upload check admits only the listed catalogue formats. Milestone 3 checks it against the oldest admitted fixture.

Contract owners:

- [Catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md), [Mokly artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md), [catalogue delivery](../docs/protocol/cloud/catalogue-delivery.md) and [desktop app](../docs/protocol/cloud/desktop-app.md).
- The [catalogue server README](../crates/mkc-catalogue-server/README.md) and the [infra README](../infra/README.md).

## Needs The User

### 1. Desktop 0.4.1 cannot talk to the current probe

- **Severity:** High. **Likelihood:** Common. **Effort:** Medium: the grade of option C.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `packages/frame/src/probe/index.ts:40`, `packages/frame/src/probe/schema.ts:107`, the section "Earlier Probes" of `docs/protocol/mokly-frame-probe-wire.md`.
- **Terms:**
  - **Wire version:** The version number in each message between the viewer's frame adapter and the frame probe. A probe ignores a message of another version.
- **Background:**
  - #642 moved the probe on `main` to wire version 5 on 2026-12-02. The probe accepts version 5 messages only.
  - Desktop 0.4.1 shipped on 2026-12-01 with a version 4 adapter. It sends a version 4 hello, then a version 3 hello.
  - Desktop 0.4.0 and earlier refuse their own origin, so 0.4.1 is the only installed shell that mounts frames.
  - The shell bundles its viewer at release time. Desktop 0.5.0, with a version 5 adapter, is the open release pull request #657.
  - A web tab that stays open across a deploy also keeps its old adapter.
- **Problem:** With this change, every publication gets the version 5 probe at the first deploy. Desktop 0.4.1 then gets no answer from any cloud page, also from the 0.24.0 pages that it shows today.
- **Impact if no action:** Every installed shell loses every cloud preview at the deploy, until it updates to 0.5.0 or later.
- **Root question:** How does an installed desktop shell keep its previews when its adapter is older than the cloud's probe, starting with desktop 0.4.1 at the first deploy of this change?
- **Options:**
  - **A.** Accept the outage. The shell shows the frame error until it updates to 0.5.0, which must release first. Record the limit in the desktop app doc. The updater has no recorded installed proof. Effort: Small.
  - **B.** Add a rule: a wire change ships a desktop release with the new adapter before the cloud serves the new probe. This change then waits for desktop 0.5.0 and for installed shells to update. Effort: Small.
  - **C.** The probe also answers the previous wire version, now 4. It keeps the version of the first hello that it accepts, and a version 4 session refuses the two version 5 events. The probe keeps that version until the user retires the desktop releases that speak it. The probe has about 730 bytes left in its 13,312-byte budget. This adds `@mokly/frame` to the scope. Effort: Medium.
  - **E.** The shell answers the probe path with the probe of its own build. It cannot reach shells that already run 0.4.1. An old shell's probe then reads pages from newer CLIs. Probe fixes reach the shell only by desktop release. Effort: Large.
  - **F.** A probe answers a hello that it cannot serve with its own version, and the adapter then asks the reader to update the app. Previews still fail, and 0.4.1 does not show the line. It needs copy, a frame state in `@mokly/ui` and its mockup. It works together with C. Effort: Medium.
  - **G.** The cloud names the oldest desktop version that it supports, and an older shell asks the reader to update. It keeps no previews, cannot reach 0.4.1, and adds a version gate. Effort: Large.
- **Left out:**
  - The viewer cannot inject a matching probe. The browser blocks script access to a page on another origin, and the catalogue CSP has no `'unsafe-eval'`.
  - The old option D, a wire version in the frame address with one probe build for each version, fails. Pages load the probe from a fixed path, so the frame address never reaches the probe request.
  - Loading the hosted viewer in the shell: the user rejected it on 2026-12-02.
  - Pinning an older probe, such as the 0.24.0 probe, in the cloud: it breaks the decision that the server serves the probe of its own build, and it takes the plain-wheel pan of #642 from the web app.
- **Wider fix:** C. The probe then follows the adapter rule in the other direction, and no release order matters. It also covers web tabs that stay open across a deploy.
- **Previous examples:** The version 4 fallback of the adapter in `docs/protocol/mokly-frame-probe-wire.md`, section "Earlier Probes". #657 says that a version 4 host no longer mounts pages that the next release builds.
- **Recommendation:** C. It keeps desktop 0.4.1 working at the deploy, and A and B both wait for an unproven updater. The plan first recommended A. The options check of 2026-12-02 found the version skew and changed it.
- **Action:** Ask the user, because the choice trades probe size and scope against an outage for installed shells, and no requirement settles it.

## Milestone 1: Documentation and protocol

Depends on: none

The cloud docs state that the catalogue server serves its own probe, and they drop the republish requirement for the desktop host.

- [ ] Update the route table and its rules in `docs/protocol/cloud/catalogue-hosting.md`: the probe path serves the cloud's probe for a publication that indexes it, and the blob URL stays exact. Record the decision of 2026-12-02.
- [ ] Update the section "Frame Boundary" of `docs/protocol/cloud/mokly-artifact-compatibility.md`. Correct its version table, which still gives frame probe wire version 4, while `docs/protocol/mokly-format-versions.md` gives 5. The page holds 250 lines, its cap, so keep the length.
- [ ] Update `docs/protocol/cloud/catalogue-delivery.md` where it names the ETag, the length or the cache of a file, if it needs the substituted response.
- [ ] Update the section "Screen Frames" of `docs/protocol/cloud/desktop-app.md`: a cloud publication needs no republish to reach the shell. Add the answer of item 1.
- [ ] Update `crates/mkc-catalogue-server/README.md` with the substitution and the setting `MKC_FRAME_PROBE_FILE`, and `infra/README.md` with the image stage.

## Milestone 2: Probe answers the previous wire version

Depends on: 1

Keep this milestone only when item 1 chooses C. Otherwise apply the answer of item 1 in Milestone 1 and delete this milestone.

- [ ] State in the section "Earlier Probes" of `docs/protocol/mokly-frame-probe-wire.md` that the probe answers a version 4 hello with a version 4 session, and record the decision.
- [ ] In `packages/frame/src/probe/`, accept a version 4 or version 5 hello, keep that version for the session, and refuse the version 5 events in a version 4 session.
- [ ] Tests in `packages/frame/tests`: a version 4 host mounts and measures, and a version 4 session gets no canvas scroll or press. Keep `probe_budget.test.ts` green.
- [ ] Regenerate the contract fixtures with `cargo xtask mokly-fixtures`.

## Milestone 3: Catalogue server

Depends on: 1, 2

The server substitutes the probe. The image and the dev script supply the file.

- [ ] Add the optional `frame_probe` path to `CatalogueSettings` in `crates/mkc-config/src/catalogue.rs`, read from `MKC_FRAME_PROBE_FILE`, with a config test.
- [ ] Read the file once in `crates/mkc-catalogue-server/src/application.rs`. Log one warning when the setting is absent or the read fails. Pass the bytes and their `BlobHash::digest` to `PublishedCatalogue`.
- [ ] In `PublishedCatalogue::serve`, substitute the probe for an indexed, non-blob, status 200 lookup of `mokly-viewer/client/frame-probe.js`. Add a memory body variant to `FileBody` and render it through the same coding and framing path.
- [ ] Unit tests: substitution with ETag and length; 304 on the cloud ETag; 200 with the cloud probe for the ETag of the uploaded copy; a byte range; a private publication keeps `no-store`; a publication without the file keeps its 404; the blob URL keeps the uploaded bytes; an absent setting serves the uploaded copy.
- [ ] Check that the current probe reads the page data of the oldest catalogue format that the upload check admits. Use the contract fixtures under `crates/mkc-mokly-contract/fixtures`.
- [ ] Add the Node stage to `infra/docker/mkc-catalogue-server.Dockerfile`, copy the probe and set `MKC_FRAME_PROBE_FILE`. Check `infra/scripts/smoke-images.py` and its tests.
- [ ] Set `MKC_FRAME_PROBE_FILE` in `scripts/cloud/dev-catalogue.sh`.
- [ ] Update `plans/follow-ups/viewer-frames-refuse-desktop-host.md` and `plans/follow-ups/desktop-update-path-not-proven.md`: a cloud publication of any admitted CLI version now gets the current probe.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 1, 2, 3

- [ ] Run `cargo nextest run -p mkc-catalogue-server -p mkc-config`, the `@mokly/frame` tests, the desktop smoke test, and the complete gate `cargo xtask check`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the deploy, open the Conductive catalogue in the installed desktop shell and check that its Desktop and Mobile frames show their content, with no republish. Under C, use desktop 0.4.1. Under A or B, use 0.5.0 or later.
