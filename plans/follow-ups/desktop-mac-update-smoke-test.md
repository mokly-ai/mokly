# Smoke-test a desktop update on a Mac

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-11-20, from the post-merge TODOs of the desktop release
  pull request plan on branch `calummoore/desktop-release-process-ujn3`.
  Rewritten on 2026-12-01 for the feed after five releases.
- **Location:** `packages/desktop/src/updates.ts` and
  `packages/desktop/src/install-location.ts`.
- **Reason:** Only a real Mac can run the walk, and the branch that added it
  was built on Linux.

- **Terms:**
  - **Squirrel.Mac:** the macOS update framework inside Electron. It accepts
    a downloaded version and replaces the app when the update installs.
  - **Read-only copy:** a copy of the app that runs from its mounted DMG, or
    from the hidden read-only place where macOS runs a downloaded app until
    the user moves it.
- **Background:**
  - Release builds of the Mokly desktop app update themselves from the
    latest release of `mokly-ai/mokly-desktop`. They take no pre-release or
    draft. Preview and local builds keep the updater off.
  - On 2026-11-24 the owner chose full desktop releases. Each release
    becomes the latest release only after the asset check of both
    platforms.
  - An installed `0.1.0` keeps its own updater. It takes the newest release
    of the feed, which can be a pre-release.
  - The app checks at launch and every four hours. On macOS it shows
    "Mokly {version} is ready" with **Restart now** and **Later** only after
    Squirrel.Mac accepts the download.
  - Help → **Check for updates** answers with "Mokly is up to date.",
    "Mokly could not check for updates. Try again later.", or "Downloading
    the new version. Mokly tells you when it is ready."
  - A failed automatic check shows no dialog.
  - A read-only copy offers "Move Mokly to Applications to get updates."
  - The logic tests use doubles. No test installs a real update.
  - The change that added this task, #423, merged on 2026-11-21. Five
    releases followed: the pre-release `0.1.0` of 2026-11-21, with versioned
    file names such as `Mokly-0.1.0-mac-arm64.dmg`, and the full releases
    `0.2.0`, `0.3.0`, `0.4.0` and `0.4.1`, with version-free names such as
    `Mokly-mac-arm64.dmg`.
  - On 2026-12-01 the latest release is `0.4.1`, published at 16:57:13Z.
    `0.4.0`, published on 2026-11-30, is the full release before it. Both
    hold the current updater, commit `10a30afe4` of 2026-11-24, so a Mac can
    run the walk now from `0.4.0` to `0.4.1`.
- **Task:** The walk updates `0.4.0` to the latest release of the feed,
  `0.4.1` on 2026-12-01. When a newer release is latest, check that version
  wherever a step names `0.4.1`.
  1. Download `Mokly-mac-arm64.dmg`, or `Mokly-mac-x64.dmg` on an Intel Mac,
     of the `v0.4.0` release, from
     `https://github.com/mokly-ai/mokly-desktop/releases/download/v0.4.0/{name}`.
     Install it into Applications. Check that macOS shows no warning about
     the developer.
  2. Turn off the network, and start Mokly from Terminal with
     `/Applications/Mokly.app/Contents/MacOS/Mokly`, so that the log shows.
     The launch check then fails without a dialog. Turn the network on, and
     choose **Check for updates**. Check the downloading dialog, then the
     ready dialog, "Mokly 0.4.1 is ready". Choose **Later**, quit, start
     again, and check `0.4.1` in About Mokly.
  3. Choose **Check for updates** in `0.4.1`. Check "Mokly is up to date.".
  4. Install `0.4.0` again from its DMG, start it with the network on, and
     wait for the ready dialog of the launch check. Choose **Restart now**.
     Check `0.4.1` in About Mokly.
  5. Quit Mokly. Open the DMG of `0.4.1`, from
     `https://github.com/mokly-ai/mokly-desktop/releases/download/v0.4.1/{name}`,
     and start Mokly from it. Check the move dialog. Choose **Move to
     Applications**. Check that the app restarts from Applications.
  6. Leave that `0.4.1` copy in Applications.
     `plans/follow-ups/desktop-update-path-not-proven.md` updates it to the
     first desktop release that reads catalogue index 10.
  7. Record each failure, with the Terminal log, in a new follow-up item.
- **Impact if no action:** A defect in the update path can stop every
  installed copy from updating, and nobody learns of it until people miss a
  fix.
- **Needs:** A Mac with Apple silicon or Intel. The releases `0.4.0` and
  `0.4.1` are on the feed since 2026-12-01.
- **Done when:** A copy installed from `0.4.0` reached `0.4.1` once through
  **Later** and once through **Restart now**, each manual check showed its
  dialog, and the DMG copy moved itself. Then delete this item.
- **Related:**
  - `plans/follow-ups/desktop-update-path-not-proven.md`: the same update
    path, one release later. That item updates an installed `0.4.1` to the
    first desktop release that reads catalogue index 10 on macOS and Linux,
    and signs it in. The `0.4.1` copy that step 6 leaves in Applications can
    serve its macOS walk.
  - `plans/follow-ups/desktop-first-latest-release-not-proven.md`: the same
    check of a real update on a Mac. That item updates an installed `0.1.0`,
    whose own updater still takes pre-releases, to the newest release. One
    Mac session can run both checks.
  - `plans/follow-ups/desktop-update-download-rejection.md`: a weaker link,
    the same `query` path of `packages/desktop/src/updates.ts`. A failed
    download in this walk can meet the unhandled rejection of that item.
