# Desktop install and update lack a recorded proof

- **Severity:** Medium (estimate). **Effort:** Medium (estimate). **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from the post-merge tasks of the deleted `plans/desktop-app-shell.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/desktop/src/updates.ts`, `.github/workflows/desktop-release.yml`, and the sections "Updates In The App" and "Verification" of `docs/protocol/cloud/desktop-distribution.md`.
- **Reason:** The proof needs published releases and a real Mac and Linux machine, outside the repository.
- **Checked:** 2026-10-31, at commit `f568853e`. The audit could not verify an installed walk. Both pre-releases are on the public feed, but no dated install, handoff or update result exists for either platform.

- **Terms:**
  - **Update feed:** The releases of the public `mokly-ai/mokly-desktop` repository, which the installed shell reads to find updates.
  - **Handoff:** The sign-in flow that hands a one-use desktop grant from the browser to the shell through the `mokly` scheme. The shell opens the sign-in page in the system browser. The signed-in page opens `mokly://auth/desktop/callback` with the grant, and the shell exchanges the grant for the window's session. `docs/protocol/cloud/desktop-sign-in.md` defines the flow.
- **Background:** PR #42 added the Electron shell on 2026-10-21. Since Deploy run 40260715261 on 2026-10-26, `main-preview` and production admit the desktop origin. The list below gives the release facts that PR #58 records, as history.
  - On 2026-10-26 the Apple secrets were added with the individual membership `UV85J3PKBX`. The certificate expires on 2027-11-25.
  - Release run 40316994987 signed and notarized both macOS packages of `0.1.0-alpha.1`. Its second attempt published all twelve files.
  - Release run 40397608619 published `0.1.0-alpha.2` with the Mokly app icon.
  - On 2026-10-31 the public feed listed both pre-releases, published on 2026-10-26. PR #58 still keeps the installed update proof open.
  - On 2026-11-24 the owner chose full desktop releases. Each release becomes the latest release only after the asset check of both platforms.
  - `packages/desktop/src/updates.ts` follows the latest release of the public feed, takes no pre-release or draft, and installs the update or opens the release page by package type. An installed `0.1.0-alpha.2` keeps its own updater, which still accepts pre-releases.
  - The section "Verification" of `docs/protocol/cloud/desktop-distribution.md` requires a manual installed walk on macOS before a desktop release pull request merges.
  - Desktop 0.4.0 and earlier accept only an HTTP(S) host origin. Desktop 0.4.1 speaks frame probe wire version 4, and desktop 0.5.0 speaks version 5. The cloud serves version 6, so both releases show "This preview could not be loaded." in each screen frame. The frame proof is separate from the install and update proof, which checks the installed version and handoff. See `plans/follow-ups/viewer-frames-refuse-desktop-host.md`.
- **Task:** Prove the installed shell and its updater, then record the results. Both pre-releases on the feed, `0.1.0-alpha.1` and `0.1.0-alpha.2`, were published on 2026-10-26, before cloud PR #132. That change merged on 2026-11-18, and this repository holds it. It replaced the email handoff with the browser grant sign-in and removed the email handoff. So the walk signs in only on a newer build.
  - Publish a new desktop release that has the browser grant sign-in.
  - On macOS, install `0.1.0-alpha.2` from the `dmg`, and run **Check for updates**.
  - Confirm that the shell updates to the new release on macOS.
  - In the updated shell, sign in through the handoff, and open a project.
  - Repeat the install, the update and the sign-in with the AppImage on Linux.
  - For each platform, record the date, the device and architecture, the installed asset, the source and target versions, the update result and the handoff result.
  - Record the results in a runbook under `docs/ops/`.
- **Impact if no action:** A broken updater can strand every installed copy on its first version, and nobody knows it.
- **Needs:** A Mac and a Linux machine, and `0.1.0-alpha.2` and the new release on the update feed.
- **Done when:** A runbook under `docs/ops/` records a dated working install, sign-in and update on both platforms. Record an updater defect only when an installed walk fails.
- **Related:**
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md): that task was to release the desktop app before the npm release that writes a new comparison layout. Such a desktop release reaches installed apps only through the updater, which this item proves. That task has no step left, because its two releases shipped, the npm release first. Neither item waits for the other.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md): a weak link, the same install step. Both tasks install or update the shell from a new desktop release. When that release has a version 6 adapter, the frame checks of that task can run in the shell that the update walk here installs. Neither item waits for the other.

Source: [the post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/desktop-app-shell.md?plain=1#L796-L825) of the deleted plan.
