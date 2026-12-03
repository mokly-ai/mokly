# Prove desktop screen frames after the release

- **Severity:** High (estimate: without the proof, a broken release leaves every desktop user without previews). **Effort:** Small (estimate: two release merges, one dependency update and one manual check). **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`. Narrowed on 2026-12-01, on the branch `calummoore/preview-could-not-be-loaded-baib`, which made the code change.
- **Location:** `packages/frame/src/probe/values.ts:119` (`hostOrigin`), `packages/desktop/src/_tests_/viewer.ts`, the `mokly-build-smoke` repository, and the section "Screen Frames" of `docs/protocol/cloud/desktop-app.md`.
- **Reason:** The proof needs a released Mokly CLI, a released desktop shell, and a publication that the released CLI made, and all three come after the merge.

- **Terms:**
  - **Desktop origin:** `mokly-app://desktop`, the origin from which the Electron shell serves the bundled web export of the app.
  - **`postMessageAdapter`:** The frame adapter of `@mokly/frame`, which `@mokly/viewer` exports. It lets the viewer talk to a screen frame on the catalogue origin.
  - **Frame probe:** The script that the CLI embeds in each published screen. It answers the adapter from inside the frame.
  - **Smoke repository:** `mokly-ai/mokly-build-smoke`, a minimal catalogue that pins `@mokly/mokly` and that Mokly Cloud builds for live checks. `docs/ops/build-template.md` describes it.
  - **Screen frame:** One preview of a screen on the viewer canvas, such as the Desktop frame or the Mobile frame of a variant. A mounted frame has `data-mokly-frame-state="ready"`. A failed frame shows "This preview could not be loaded." with Try again.
- **Background:**
  - Until this change, the adapter and the frame probe accepted only an HTTP(S) host origin. In the desktop shell every screen frame showed "This preview could not be loaded.", also with `@mokly/mokly` 0.22.0, whose frame probe speaks wire version 4.
  - On 2026-12-01 the owner chose to accept a host origin of any scheme with an authority. The frame origin stays HTTP(S). `docs/protocol/mokly-frame-probe-wire.md` holds the rule.
  - `@mokly/mokly` 0.23.0 and desktop 0.4.0 were released before the change. So the change ships in the first release after each of them.
  - Release Please opens one release pull request for Mokly, from the repository root, and one for the desktop shell, from the `packages` path. `.github/workflows/release.yml` publishes each release after its pull request merges, and `.github/workflows/desktop-release.yml` builds the desktop assets.
  - The adapter reaches the shell only in a new desktop release, because the shell serves a bundled export. The frame probe reaches a catalogue only when the project publishes again with a CLI release that holds the change. Cloud builds use the CLI version of the project's lockfile.
  - The desktop smoke test publishes `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`. The change regenerated that fixture with `cargo xtask mokly-fixtures`, so the fixture holds the new frame probe, and the test expects a ready frame before any release.
- **Task:** Do the steps below in order.
  - Merge the Mokly release pull request after 0.23.0 that holds the change, and wait for the npm publish of `@mokly/mokly`.
  - Merge the desktop release pull request after 0.4.0 that holds the change, and wait for its release assets.
  - Update `@mokly/mokly` and `package-lock.json` in the smoke repository to that release, and merge it to `main`. The push starts a Mokly Cloud build of `main`, which runs `npm ci` and the repository's own `mokly` binary.
  - Install or update the desktop shell, open the smoke catalogue, and check that the Desktop and Mobile frames of the Welcome screen show their content and no "This preview could not be loaded." line.
- **Impact if no action:** Nobody knows whether installed shells show previews. A catalogue that an earlier CLI published keeps the frame error in the shell.
- **Needs:** Both releases, the Mokly Cloud build of the smoke repository, and a Mac or Linux machine with the installed shell.
- **Done when:** The installed desktop shell shows the screen frames of a smoke repository publication that the released CLI made.
- **Related:** [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md): a weak link. It uses the same two release pull requests for the same class of cause: a viewer change reaches desktop installs only through a desktop release. The release steps here are done, because commit `b267fde0e` is in `v0.24.0` and in `desktop-v0.4.1`, so the orders of the two tasks do not conflict. The check of an installed shell here can run with that task. Neither item waits for the other. `plans/follow-ups/desktop-smoke-frame-error-flaky.md`: the same test file and the same symptom, desktop frames that end in `error`, from a cause that is not known yet.
