# Desktop opens forged frame tabs without a click

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the review of `calummoore/external-link-interaction-6rxr`, outside the scope.
- **Location:** `packages/viewer/src/shell/frame_event_router.tsx:51`, `packages/viewer/src/shell/store_host.ts:289`, `packages/viewer/src/viewer/environment.ts:26`, `packages/desktop/src/navigation.ts:81`
- **Reason:** The fix changes how catalogue links behave on `main`. On 2026-12-04 the user chose the reader-action gate for external links and asked whether it covers catalogue links.

- **Terms:**
  - **Frame probe:** the Mokly script that runs inside each published page and reports link clicks to the viewer with `postMessage`.
  - **Desktop shell:** the Electron app under `packages/desktop` that hosts the Mokly Cloud app.
- **Background:** In Mokly Cloud, publication scripts run in the same window as the frame probe. The host posts its `hello` message, with the session nonce, to that window. For a catalogue link with a `_blank` target, `frame_event_router.tsx` calls `openFrame`, which calls `window.open` through `environment.ts`. In the desktop shell, `setWindowOpenHandler` in `packages/desktop/src/navigation.ts` sends a new window with an `http` or `https` catalogue URL to the system browser.
- **Problem:** A publication script can read the nonce and post a forged `navigation` message with a `_blank` target. Electron applies no popup blocker, so the desktop shell then likely opens the system browser on a catalogue URL with no reader click. This is a reading of the code, not a run.
- **Impact if no action:** A publication can open the reader's system browser on catalogue pages without a click.
- **Root question:** How does the host make sure that each tab a frame message causes follows a reader action?
- **Options:**
  - **A.** In `frame_event_router.tsx`, apply the `readerActivated` check, which external links already use, to each catalogue link that opens a new tab. Add the case to `packages/viewer/tests/frame_tab_action.test.tsx`. Effort: Small.
  - **B.** Apply a check in the desktop window-open handler. The handler gets no activation flag, so the app page must tell the main process about each reader action. This adds a message between the two processes. Effort: Medium.
- **Left out:** A check of the message itself cannot work, because the publication can read the nonce. Only a host-side activation check can tell a reader action apart.
- **Wider fix:** A. It covers every tab that a frame message causes.
- **Previous examples:** None found.
- **Related:** None. The external link rules of `docs/protocol/mokly-frame-link-navigation.md` already hold the same gate for external links.
- **Recommendation:** A. One check at each host tab action covers every tab that a frame message causes.
- **Action:** ask the user, because the fix changes the behaviour of catalogue links on `main`.
