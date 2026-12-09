# Prove desktop screen frames after the release

- **Severity:** High (estimate: without the proof, a broken release leaves every desktop user without previews). **Effort:** Medium (estimate: two proofs, each with one smoke repository update, one cloud build and one manual check, and two release merges before the second). **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`. Narrowed on 2026-12-01, on the branch `calummoore/preview-could-not-be-loaded-baib`, which made the code change. Widened on 2026-12-01 with a proof before the smaller catalogue cutover, after the releases `@mokly/mokly` 0.24.0 and desktop 0.4.1.
- **Location:** `packages/frame/src/probe/values.ts:123-124` (`hostOrigin`), `crates/mkc-catalogue-server/src/frame_probe.rs`, `packages/desktop/src/_tests_/viewer.ts`, `.github/workflows/desktop-release.yml:161-164`, the `mokly-build-smoke` repository, and the section "Screen Frames" of `docs/protocol/cloud/desktop-app.md`.
- **Reason:** The proof needs the cloud probe deploy and an installed desktop shell with a compatible adapter and index reader. The proof after the index 11 cutover also needs the index 11 releases of Mokly and the desktop shell.

- **Terms:**
  - **Desktop origin:** `mokly-app://desktop`, the origin from which the Electron shell serves the bundled web export of the app.
  - **`postMessageAdapter`:** The frame adapter of `@mokly/frame`, which `@mokly/viewer` exports. It lets the viewer talk to a screen frame on the catalogue origin.
  - **Frame probe:** The script that the CLI embeds in each published screen. It answers the adapter from inside the frame.
  - **Smoke repository:** `mokly-ai/mokly-build-smoke`, a minimal catalogue that pins `@mokly/mokly` and that Mokly Cloud builds for live checks. `docs/ops/build-template.md:280-287` describes it. Each environment has its own project of it.
  - **Screen frame:** One preview of a screen on the viewer canvas, such as the Desktop frame or the Mobile frame of a variant. A mounted frame has `data-mokly-frame-state="ready"`. A failed frame shows "This preview could not be loaded." with Try again.
- **Background:**
  - Until this change, #633, commit `b267fde0e` of 2026-12-01, the adapter and the frame probe accepted only an HTTP(S) host origin. In the desktop shell every screen frame showed "This preview could not be loaded.", also with `@mokly/mokly` 0.22.0, whose frame probe speaks wire version 4.
  - On 2026-12-01 the owner chose to accept a host origin of any scheme with an authority. The frame origin stays HTTP(S). `docs/protocol/mokly-frame-probe-wire.md` holds the rule.
  - `@mokly/mokly` 0.23.0 and desktop 0.4.0 were released before the change. The fix shipped on 2026-12-01 in `@mokly/mokly` 0.24.0 and desktop 0.4.1. The tags `v0.24.0` and `desktop-v0.4.1` both hold commit `b267fde0e`.
  - A later change, the index 11 change of the branch `calummoore/json-optimisation-plan-4bg8`, raises the catalogue index to version 11 and the entry detail to version 5. Its merge commit is the commit that brings `pub const CATALOGUE_INDEX: u32 = 11;` of `crates/mokly-model/src/versions.rs` to `main`. `git log --first-parent --format=%H -S 'CATALOGUE_INDEX: u32 = 11' origin/main -- crates/mokly-model/src/versions.rs` prints it. After the deploy of its merge commit, the receiver accepts only index 11, and the viewer reads only index 11 and entry detail 5, as the section "Index 11 Cutover" of `docs/ops/mokly-release-cutover.md` says. `@mokly/mokly` 0.24.0 writes index 9, and desktop 0.4.1 reads only index 9. Each release that holds the later change also holds this change, because this change merged to `main` first.
  - On 2026-12-01 production accepted index 9. At `origin/main` commit `cced4990a` of that date, `crates/mkc-mokly-contract/src/index.rs:30` reads `json::schema_version(bytes, 9)`. That receiver accepted Mokly 0.24.0 publications for desktop 0.4.1. This was the setup of the proof proposed on that date. #646 raised the receiver and stored-index reader to index 10.
  - A release shell is built with the production API and app origins: `.github/workflows/desktop-release.yml:161-164` runs `packages/desktop/scripts/release-environment.py production`. So each proof signs in to production and opens the production project of the smoke repository.
  - The macOS app and the `.deb` register the `mokly` scheme of the sign-in handoff. An AppImage registers it only when the reader integrates it into the desktop, as `docs/protocol/cloud/desktop-app.md:185-188` says.
  - On 2026-12-01 the smoke repository's `main`, commit `8676aff` of 2026-11-27, pins `@mokly/mokly` 0.22.0 in `package.json` and `package-lock.json`. Its Welcome screen is `specs/welcome.screen.html`, with its variant `first-visit`. `docs/ops/build-template.md:282` calls it the one HTML screen with one variant.
  - Release Please opens one release pull request for Mokly, from the repository root, and one for the desktop shell, from the `packages` path. `.github/workflows/release.yml` publishes each release after its pull request merges, and `.github/workflows/desktop-release.yml` builds the desktop assets.
  - The adapter reaches the shell only in a new desktop release, because the shell serves a bundled export. Outside Mokly Cloud, the frame probe reaches a catalogue only when the project publishes again with a CLI release that holds the change.
  - The desktop smoke test publishes `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`. The change regenerated that fixture with `cargo xtask mokly-fixtures`, so the fixture holds the new frame probe, and the test expects a ready frame before any release.
  - On 2026-12-02 the user chose to serve the catalogue server's deployed
    probe at `/mokly-viewer/client/frame-probe.js` for every admitted
    publication. The "Frame Probe" section of
    `docs/protocol/cloud/catalogue-hosting.md` defines it. An admitted
    publication can use that probe without republication. Outside Mokly
    Cloud a catalogue needs a new build to receive a new probe.
  - #642 moved the probe to wire version 5. Desktop 0.4.1 speaks version 4
    and shows the frame error after the cloud probe deploy. On 2026-12-02
    the user accepted this while the product is not live. The desktop 0.5.0
    release of 2026-12-03 brought the wire 5 adapter and the index 10
    reader. `plans/follow-ups/frame-probe-answers-previous-wire-version.md`
    holds the later fix.
  - The proof proposed on 2026-12-01 used desktop 0.4.1 and a 0.24.0
    publication. It required an index 9 viewer and the wire 4 probe.
    The cloud probe deploy and the index 10 release supersede that setup.
- **Task:** Start the shell and sign in through the browser handoff with
  an account that can read the production smoke project. On Linux, install
  the `.deb` or integrate the AppImage so the handoff reaches the shell.
  - After the cloud probe deploy and while production still serves index
    10, use desktop 0.5.0. Open the smoke catalogue and an existing
    publication from Mokly 0.25.0, 0.25.1, or 0.26.0. Check that the Desktop and
    Mobile frames of the Welcome screen show their content. An older
    smoke catalogue needs a new publish only if its index is unsupported.
    Record the date, shell version, platform, publications and result.
  - After the index 11 deploy, run the cutover proof:
    1. Wait for the Mokly release that writes catalogue index 11 and
       entry detail 5. Its tag sets those numbers in
       `crates/mokly-model/src/versions.rs`. The receiver refuses older
       indexes with HTTP 426 `upload-unsupported-version`.
    2. Wait for the desktop release that includes the same cutover. Its
       tag sets catalogue index 11 and entry detail 5 in the viewer's
       readers. The earlier shell shows "This catalogue needs a compatible
       viewer" when it opens an index 11 publication.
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
  smoke project, a cloud probe deploy, and a desktop release that speaks
  its wire version. The cutover proof also needs the index 11 deploy,
  the two index 11 releases and write access to the smoke repository.
- **Done when:** The pull request that deletes this item records that an
  installed shell shows the frames of a production index 11 publication.
  The proof also shows that a catalogue keeps working after a compatible
  cloud probe deploy at its existing URL. Use the index 10 window or a
  retained index 11 publication for that check.
- **Related:**
  - `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`:
    the desktop origin matters to both the frames and the cookie test.
  - `plans/follow-ups/desktop-update-path-not-proven.md`: the same installed
    shell. Its updated shell can serve the proof after the index 11 cutover.
  - `plans/follow-ups/stable-publish-proof-incomplete.md`,
    `plans/follow-ups/hosted-upload-reuse-check.md`, and
    `plans/follow-ups/conductive-cloud-build-time-check.md`: each also
    waits for the first Mokly release that writes catalogue index 11.
  - `plans/follow-ups/mokly-018-release-cutover.md`: step 7 runs the
    publish proof with the same release.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md):
    both use the desktop and npm release paths. The original host-origin
    fix `b267fde0e` already shipped in `v0.24.0` and `desktop-v0.4.1`.
    Neither item waits for the other.
  - [frame-probe-host-check-admits-invalid-origins.md](./frame-probe-host-check-admits-invalid-origins.md): a weak link. The same function, `hostOrigin` in `packages/frame/src/probe/values.ts:123-124`. That item corrects its comment, or makes it refuse more values. The desktop origin `mokly-app://desktop` must still pass it, and the check here shows that in an installed shell.
  - [desktop-local-mode-needs-serve-contract.md](./desktop-local-mode-needs-serve-contract.md): work that waits. Local mode frames its screens in the desktop shell through the same frame probe rule, so this proof covers its frames too.
