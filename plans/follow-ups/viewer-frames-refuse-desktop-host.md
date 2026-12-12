# Prove desktop screen frames after the release

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`. Narrowed on 2026-12-01, on the branch `calummoore/preview-could-not-be-loaded-baib`, which made the code change. Widened on 2026-12-01 with a proof before the smaller catalogue cutover, after the releases `@mokly/mokly` 0.24.0 and desktop 0.4.1.
- **Location:** `packages/frame/src/probe/values.ts:141-142` (`hostOrigin`), `crates/mkc-catalogue-server/src/frame_probe.rs`, `packages/desktop/src/_tests_/viewer.ts`, `.github/workflows/desktop-release.yml:161-164`, the `mokly-build-smoke` repository, and the section "Screen Frames" of `docs/protocol/cloud/desktop-app.md`.
- **Reason:** The proof needs the cloud's version 6 probe deploy and a desktop release with a version 6 adapter, and its cutover part also needs the index 11 releases.

- **Terms:**
  - **Desktop origin:** `mokly-app://desktop`, the origin from which the Electron shell serves the bundled web export of the app.
  - **`postMessageAdapter`:** the frame adapter of `@mokly/frame`, exported by `@mokly/viewer`, through which the viewer talks to a screen frame on the catalogue origin.
  - **Frame probe:** the script that the CLI embeds in each published screen, which answers the adapter from inside the frame.
  - **Smoke repository:** `mokly-ai/mokly-build-smoke`, a minimal catalogue that pins `@mokly/mokly` and that Mokly Cloud builds for live checks, one project in each environment.
  - **Screen frame:** one preview of a screen on the viewer canvas, such as the Desktop frame or the Mobile frame of a variant.
- **Background:**
  - The severity is an estimate: without the proof, a broken release leaves every desktop user without previews.
  - The effort is an estimate: two proofs, each with one smoke repository update, one cloud build and one manual check.
  - The second proof needs two release merges first.
  - A mounted screen frame has `data-mokly-frame-state="ready"`.
  - A failed screen frame shows "This preview could not be loaded." with Try again.
  - `docs/ops/build-template.md:280-287` describes the smoke repository.
  - Until #633, commit `b267fde0e` of 2026-12-01, the adapter and the frame probe accepted only an HTTP(S) host origin.
  - So in the desktop shell every screen frame showed "This preview could not be loaded.", also with `@mokly/mokly` 0.22.0, whose frame probe speaks wire version 4.
  - On 2026-12-01 the owner chose to accept a host origin of any scheme with an authority. The frame origin stays HTTP(S).
  - `docs/protocol/mokly-frame-probe-wire.md` holds the host-origin rule.
  - `@mokly/mokly` 0.23.0 and desktop 0.4.0 were released before #633.
  - The fix shipped on 2026-12-01 in `@mokly/mokly` 0.24.0 and desktop 0.4.1. The tags `v0.24.0` and `desktop-v0.4.1` both hold commit `b267fde0e`.
  - A later change, the index 11 change of the branch `calummoore/json-optimisation-plan-4bg8`, raises the catalogue index to version 11 and the entry detail to version 5.
  - Its merge commit is the commit that brings `pub const CATALOGUE_INDEX: u32 = 11;` of `crates/mokly-model/src/versions.rs` to `main`.
  - `git log --first-parent --format=%H -S 'CATALOGUE_INDEX: u32 = 11' origin/main -- crates/mokly-model/src/versions.rs` prints that merge commit.
  - After the deploy of that merge commit, the receiver accepts only index 11, and the viewer reads only index 11 and entry detail 5, as the section "Index 11 Cutover" of `docs/ops/mokly-release-cutover.md` says.
  - `@mokly/mokly` 0.24.0 writes index 9, and desktop 0.4.1 reads only index 9.
  - Each release that holds the index 11 change also holds #633, because #633 merged to `main` first.
  - On 2026-12-01 production accepted index 9: at `origin/main` commit `cced4990a` of that date, `crates/mkc-mokly-contract/src/index.rs:30` reads `json::schema_version(bytes, 9)`.
  - That receiver accepted Mokly 0.24.0 publications for desktop 0.4.1.
  - The proof proposed on 2026-12-01 used desktop 0.4.1 and a 0.24.0 publication, with an index 9 viewer and the wire 4 probe. The cloud probe deploy and the index 10 release supersede that setup.
  - #646 raised the receiver and stored-index reader to index 10.
  - A release shell is built with the production API and app origins: `.github/workflows/desktop-release.yml:161-164` runs `packages/desktop/scripts/release-environment.py production`.
  - So each proof signs in to production and opens the production project of the smoke repository.
  - The macOS app and the `.deb` register the `mokly` scheme of the sign-in handoff.
  - An AppImage registers that scheme only when the reader integrates it into the desktop, as `docs/protocol/cloud/desktop-app.md:188-190` says.
  - On 2026-12-01 the smoke repository's `main`, commit `8676aff` of 2026-11-27, pins `@mokly/mokly` 0.22.0 in `package.json` and `package-lock.json`.
  - Its Welcome screen is `specs/welcome.screen.html`, with its variant `first-visit`. `docs/ops/build-template.md:282` calls it the one HTML screen with one variant.
  - Release Please opens one release pull request for Mokly, from the repository root, and one for the desktop shell, from the `packages` path.
  - `.github/workflows/release.yml` publishes each release after its pull request merges, and `.github/workflows/desktop-release.yml` builds the desktop assets.
  - The adapter reaches the shell only in a new desktop release, because the shell serves a bundled export.
  - Outside Mokly Cloud, the frame probe reaches a catalogue only when the project publishes again with a CLI release that holds the change.
  - The desktop smoke test publishes `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`.
  - #633 regenerated that fixture with `cargo xtask mokly-fixtures`, so the fixture holds the new frame probe, and the test expects a ready frame before any release.
  - On 2026-12-02 the user chose to serve the catalogue server's deployed probe at `/mokly-viewer/client/frame-probe.js` for every admitted publication. The "Frame Probe" section of `docs/protocol/cloud/catalogue-hosting.md` defines it.
  - An admitted publication can use that probe without republication, whatever CLI made it.
  - Outside Mokly Cloud a catalogue needs a new build to receive a new probe.
  - #642 moved the probe to wire version 5. Desktop 0.4.1 speaks version 4 and shows the frame error after the cloud probe deploy.
  - On 2026-12-02 the user accepted that frame error while the product is not live.
  - The desktop 0.5.0 release of 2026-12-03 brought the wire 5 adapter and the index 10 reader.
  - Since the element inspection change, #808 (`f3dadbacb`) of 2026-12-09, the cloud's frame probe speaks wire version 6, and the probe speaks only its own version.
  - A desktop release whose adapter does not speak version 6 shows the frame error in each cloud frame until it updates. Desktop 0.5.0 is such a release, because its adapter speaks versions 5 and 4.
  - The section "Screen Frames" of `docs/protocol/cloud/desktop-app.md` states that general rule. So each proof here needs a desktop release whose adapter speaks version 6.
  - `plans/follow-ups/frame-probe-answers-previous-wire-version.md` holds the later fix.
- **Task:** Start the shell and sign in through the browser handoff with
  an account that can read the production smoke project. On Linux, install
  the `.deb` or integrate the AppImage so the handoff reaches the shell.
  - After the deploy that serves the cloud's version 6 probe and while
    production still serves index 10, use the first desktop release with a
    version 6 adapter. Merge its release pull request after the macOS hand
    smoke test, and wait for its release assets. Open the smoke catalogue
    and an existing publication from Mokly 0.25.1, 0.26.0 or 0.27.0. npm has no
    0.25.0. Check that the Desktop and Mobile frames of the Welcome screen
    show their content and no "This preview could not be loaded." line. An
    older smoke catalogue needs a new publish only if its index is
    unsupported. Record the date, shell version, platform, publications and
    result.
  - After the index 11 deploy, run the cutover proof:
    1. Wait for the Mokly release that writes catalogue index 11 and
       entry detail 5. Its tag sets those numbers in
       `crates/mokly-model/src/versions.rs`. The receiver refuses older
       indexes with HTTP 426 `upload-unsupported-version`.
    2. Wait for the desktop release that includes the same cutover. Its
       tag sets catalogue index 11 and entry detail 5 in the viewer's
       readers, and its adapter speaks version 6. The earlier shell shows
       "This catalogue needs a compatible viewer" when it opens an index 11
       publication.
    3. Update `@mokly/mokly` and `package-lock.json` in
       `mokly-ai/mokly-build-smoke` to the index 11 release. The merge to
       its default branch starts a production build.
    4. Install or update to the index 11 desktop release and sign in.
       Open the publication and check the same frames. Record the result
       in the pull request that deletes this item.
  - If the pre-cutover window has closed, record that fact. Check frame
    delivery on a retained index 11 publication after a deploy that serves
    a compatible probe. Use the existing publication URL.
- **Impact if no action:** Nobody knows whether the installed shell shows
  frames with the cloud's probe or whether the updated shell opens the new
  catalogue format.
- **Needs:** A Mac or Linux machine, a production account with access to the
  smoke project, a cloud probe deploy, and a desktop release with a version
  6 adapter. The cutover proof also needs the index 11 deploy,
  the two index 11 releases and write access to the smoke repository.
- **Done when:** The pull request that deletes this item records that an
  installed shell shows the frames of a production index 11 publication.
  The proof also shows that a catalogue keeps working after a compatible
  cloud probe deploy at its existing URL. Use the index 10 window or a
  retained index 11 publication for that check.
- **Related:**
  - [private-catalogues-lose-changes-and-blocked-cookie-access.md](./private-catalogues-lose-changes-and-blocked-cookie-access.md): the same code. The desktop origin matters to both the frames and the cookie test. The desktop viewer proof makes its project private at `packages/desktop/src/_tests_/viewer.ts:15`, so its frames in the shell also need the catalogue cookie of that item. When the shell refuses that cookie, each frame of a private catalogue shows the frame error too.
  - [desktop-update-path-not-proven.md](./desktop-update-path-not-proven.md): a weak link, the same installed shell and the same install step. Both tasks install or update the shell from a new desktop release. When that release has a version 6 adapter, the frame checks here can run in the shell that its update walk installs, also for the proof after the index 11 cutover. Neither item waits for the other.
  - `plans/follow-ups/stable-publish-proof-incomplete.md`,
    `plans/follow-ups/hosted-upload-reuse-check.md`, and
    `plans/follow-ups/conductive-cloud-build-time-check.md`: each also
    waits for the first Mokly release that writes catalogue index 11.
  - `plans/follow-ups/mokly-018-release-cutover.md`: step 7 runs the
    publish proof with the same release.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md): a weak link with the same class of cause: a viewer change reaches desktop installs only through a desktop release. That task has no step left, because its two releases shipped, the npm release first. The original host-origin fix `b267fde0e` already shipped in `v0.24.0` and `desktop-v0.4.1`. The proof here merges no npm release pull request. Neither item waits for the other.
  - [desktop-smoke-frame-error-flaky.md](./desktop-smoke-frame-error-flaky.md): the same test file, `packages/desktop/src/_tests_/viewer.ts`, and the same symptom, desktop frames that end in `error`, from a cause that is not known yet.
  - [frame-probe-answers-previous-wire-version.md](./frame-probe-answers-previous-wire-version.md): the same cause, an installed adapter that does not speak the wire version of the cloud's probe. Its option C, a probe that also answers the previous version, would let desktop 0.5.0 show cloud frames again. The first proof here would then need no new desktop release.
  - [frame-probe-host-check-admits-invalid-origins.md](./frame-probe-host-check-admits-invalid-origins.md): a weak link. The same function, `hostOrigin` in `packages/frame/src/probe/values.ts:141-142`. That item corrects its comment, or makes it refuse more values. The desktop origin `mokly-app://desktop` must still pass it, and the check here shows that in an installed shell.
  - [serve-host-page-names-a-null-origin-for-other-schemes.md](./serve-host-page-names-a-null-origin-for-other-schemes.md): a weak link, the same rule. It states the serialized form of the desktop origin, which the owner's choice of 2026-12-01 here accepts as a host origin. Neither item waits for the other.
  - [desktop-local-mode-needs-serve-contract.md](./desktop-local-mode-needs-serve-contract.md): work that waits. Local mode frames its screens in the desktop shell through the same frame probe rule, so this proof covers its frames too.
  - [desktop-live-screens-refuse-prop-edits.md](./desktop-live-screens-refuse-prop-edits.md): the same desktop shell. The live screens of an agent branch frame their documents through the same frame probe rule, and a check of them in the shell belongs beside this proof. Neither item waits for the other.
  - [desktop-release-skips-the-production-api-check.md](./desktop-release-skips-the-production-api-check.md): a weak link, the same release workflow and release shell. Its option A keeps a release in draft until production serves its commit, so the desktop release that the proof here needs becomes the latest only after that check. Neither item waits for the other.
