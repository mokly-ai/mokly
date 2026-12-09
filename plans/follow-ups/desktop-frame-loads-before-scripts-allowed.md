# A desktop frame can load before scripts are allowed

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-05, from the branch `calummoore/live-presence-cursors-implementation-degj`, its complete gate run.
- **Location:** `packages/frame/src/adapters/post_message_adapter.ts` lines 258 to 285 (the `load` handler, the `sandbox` attribute and `location.replace`), and the desktop smoke `packages/desktop/src/_tests_/viewer.ts` line 37.
- **Reason:** The race is older than the branch that found it: that branch changed no line of the mount, the `load` handler or the `sandbox` attribute.

- **Terms:**
  - **Cross-origin adapter:** `postMessageAdapter` of `@mokly/frame`, which mounts a published page in an iframe and talks to its frame probe through `postMessage`.
  - **Desktop smoke:** the Electron browser test `packages/desktop/src/_tests_/desktop.spec.ts`, which the `cloud-desktop` suite of the gate runs.
- **Background:**
  - To mount a frame, the adapter adds its `load` listener, sets `sandbox` to `allow-same-origin allow-scripts`, and calls `frame.contentWindow.location.replace` with the page address and its `mokly-host` parameter.
  - The `load` handler treats the first load as the mounted page: it sends `hello` and starts a 5-second timer that ends the mount with `timeout`.
- **Problem:** In one `cloud-desktop` run of 2026-12-05 at commit `8ce877448`, the desktop frame of the Start entry loaded the page without the `mokly-host` parameter 8 ms before its `sandbox` attribute gained `allow-scripts`, and no second navigation followed. The probe never ran in that frame, the handshake timed out, and the frame showed `data-mokly-frame-state="error"`. The mobile frame of the same page reached `ready`. A rerun of the suite passed.
- **Screenshot:** None, because the failure shows only in the Electron smoke's trace, whose frame events the gate log keeps.
- **Impact if no action:** The `cloud-desktop` suite fails now and then, and a reader can see a frame that fails to load until Try again.
- **Root question:** How does the adapter make sure that the load it counts is the navigation it started, with scripts allowed?
- **Options:**
  - **A.** Ignore a load whose document address lacks the mount's `mokly-host` parameter, and count only the load of the navigation that the adapter started. Effort: Small.
  - **B.** Set the `sandbox` attribute and the page address before the iframe enters the document, so that no earlier load exists. This moves part of the mount to the host that creates the iframe. Effort: Medium.
- **Left out:** A longer handshake timer, because the probe never runs in that document.
- **Wider fix:** A, because the adapter then never counts a load that it did not start.
- **Previous examples:** `plans/follow-ups/reloaded-frame-keeps-pointer-session.md`, another case of a later or earlier load that the adapter misreads.
- **Related:** `plans/follow-ups/reloaded-frame-keeps-pointer-session.md`, the same `load` handler: its fix changes what a later load does, and this item changes which load counts as the first.
- **Recommendation:** A. It needs no change of the hosts and makes the first load deterministic.
- **Action:** fix after merge, apply A, because the race is older than this branch and the rerun passed.
