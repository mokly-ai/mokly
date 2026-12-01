# Desktop install and update lack a recorded proof

- **Severity:** Medium (estimate). **Effort:** Medium (estimate). **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/desktop/src/updates.ts`, `packages/desktop/src/handoff.ts`, `.github/workflows/desktop-release.yml`, the sections "Updates In The App" and "Verification" of `docs/protocol/cloud/desktop-distribution.md`, and the section "Index 10 Cutover" of `docs/ops/mokly-release-cutover.md`.
- **Reason:** The proof needs published releases and a real Mac and Linux machine, outside the repository.
- **Checked:** 2026-10-31, at commit `f568853e`. The audit could not verify an installed walk. Both pre-releases are on the public feed, but no dated install, handoff or update result exists for either platform. Checked again on 2026-12-01: the feed holds four releases with the browser grant sign-in, and no item or doc records an installed walk.

- **Terms:**
  - **Update feed:** The releases of the public `mokly-ai/mokly-desktop` repository, which the installed shell reads to find updates.
  - **Handoff:** The sign-in flow that hands a one-use desktop grant from the browser to the shell through the `mokly` scheme. The shell opens the sign-in page in the system browser. The signed-in page opens `mokly://auth/desktop/callback` with the grant, and the shell exchanges the grant for the window's session. `docs/protocol/cloud/desktop-sign-in.md` defines the flow.
- **Background:** PR #42 added the Electron shell on 2026-10-21. Since Deploy run 40260715261 on 2026-10-26, `main-preview` and production admit the desktop origin. The first five bullets below give the release facts that PR #58 records, as history.
  - On 2026-10-26 the Apple secrets were added with the individual membership `UV85J3PKBX`. The certificate expires on 2027-11-25.
  - Release run 40316994987 signed and notarized both macOS packages of `0.1.0-alpha.1`. Its second attempt published all twelve files.
  - Release run 40397608619 published `0.1.0-alpha.2` with the Mokly app icon.
  - On 2026-10-31 the public feed listed both pre-releases, published on 2026-10-26. PR #58 still keeps the installed update proof open.
  - Cloud PR #132 merged on 2026-11-18, and this repository holds it. It replaced the email handoff with the browser grant sign-in and removed the email handoff. `0.1.0-alpha.1` and `0.1.0-alpha.2` came before it, so the walk signs in only on a newer build.
  - On 2026-11-24 the owner chose full desktop releases. Each release becomes the latest release only after the asset check of both platforms.
  - On 2026-12-01 the public feed listed `0.4.0` as its latest release, published on 2026-11-30, the full releases `0.3.0` of 2026-11-27 and `0.2.0` of 2026-11-24, the pre-release `0.1.0` of 2026-11-21, and the two pre-releases of 2026-10-26. The tags `desktop-v0.1.0` to `desktop-v0.4.0` of this repository hold these four releases. Each comes after cloud PR #132: `packages/desktop/src/handoff.ts:5` at `desktop-v0.1.0` already accepts the grant address.
  - `packages/desktop/src/updates.ts` follows the latest release of the public feed, takes no pre-release or draft, and installs the update or opens the release page by package type. Its last change is commit `10a30afe4` of 2026-11-24, which `desktop-v0.2.0` and every later tag hold, so `0.4.0` runs the current updater. An installed `0.1.0-alpha.2` keeps its own updater, which still accepts pre-releases.
  - The section "Verification" of `docs/protocol/cloud/desktop-distribution.md` requires a manual installed walk on macOS before a desktop release pull request merges: install from the `dmg`, sign in through the browser, open a project and run **Check for updates**.
  - Desktop 0.4.0 and earlier accept only an HTTP(S) host origin, and do not read catalogue index 10. Such a shell shows "This preview could not be loaded." in each screen frame. After the index 10 cutover of `docs/ops/mokly-release-cutover.md`, the receiver accepts only index 10, so such a shell opens the viewer's version error, "This catalogue needs a compatible viewer", for every new publication. Step 2 of that cutover merges the desktop release pull request that holds the merge commit of the index 10 change, and an installed shell reads index 10 only after it updates to that release.
  - Screens that `@mokly/mokly` 0.23.0 or earlier published accept only an HTTP(S) host origin, and those releases write index 9 or older. So after the cutover, a shell that reads index 10 opens the same version error for such a publication, and mounts no frame. The frame fix merged as #633, commit `b267fde0e`, at `packages/frame/src/probe/values.ts:119`. `plans/follow-ups/viewer-frames-refuse-desktop-host.md` holds its proof after the release. Neither error is evidence that the install or the update failed.
- **Task:** Prove the installed shell and its updater across the index 10 cutover, then record the results. Install `0.4.0` first, the latest release before the cutover. Update to the first desktop release that holds the merge commit of the index 10 change, which step 2 of the cutover publishes.
  - Before that release, on macOS, install `0.4.0` from `Mokly-mac-arm64.dmg` or `Mokly-mac-x64.dmg` into Applications, and start it.
  - After that release is the latest release of the feed, run **Check for updates** in the installed `0.4.0`.
  - Confirm that the shell updates to that release on macOS.
  - In the updated shell, sign in through the handoff, and open a project with a publication that a release that writes index 10 made.
  - Repeat the install, the update and the sign-in with `Mokly-linux-x86_64.AppImage` on Linux.
  - For each platform, record the date, the device and architecture, the installed asset, the source and target versions, the update result and the handoff result.
  - Record the results in the pull request that deletes this item. Record each failure in a new follow-up item, with the log of the shell.
- **Impact if no action:** A broken updater can strand every installed copy on its first version, and nobody knows it. After the cutover, an installed `0.4.0` that does not update opens the version error for every new publication.
- **Needs:** A Mac and a Linux machine, `0.4.0` on the update feed, the deploy of the index 10 change, and the first desktop release that reads index 10 as the latest release of the feed.
- **Done when:** The pull request that deletes this item records a dated working install, update and sign-in on both platforms, from `0.4.0` to the first desktop release that reads index 10. Record an updater defect only when an installed walk fails.
- **Related:**
  - `plans/follow-ups/desktop-mac-update-smoke-test.md`: the same task on macOS. That item installs an earlier release from the `dmg`, runs **Check for updates** and confirms the update. It also checks **Later**, **Restart now** and the move to Applications. One installed walk can serve both items.
  - `plans/follow-ups/desktop-first-latest-release-not-proven.md`: the same proof on the same files. Its task also checks that an installed `0.1.0` finds the new release with **Check for updates** and installs it, and it records `v0.1.0` as the newest release of 2026-11-24.
  - `plans/follow-ups/desktop-browser-sign-in-packaged-smoke.md`: the same sign-in step. That item signs packaged builds in through the browser against `main-preview`, and the walk here signs the installed and the updated shell in through the handoff.
  - `plans/follow-ups/viewer-frames-refuse-desktop-host.md`: the same installed shell after the cutover. That item checks the screen frames in the first desktop release that reads index 10, the release that the walk here updates to, so one installed shell can serve both.
  - `plans/follow-ups/desktop-update-download-rejection.md`: a weaker link, the same file, `packages/desktop/src/updates.ts`. A failed download in the walk here can meet the unhandled rejection of that item.

Source: [the post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/desktop-app-shell.md?plain=1#L796-L825) of the deleted plan.
