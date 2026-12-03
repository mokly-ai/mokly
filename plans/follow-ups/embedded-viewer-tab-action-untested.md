# Embedded viewer tab action has no test

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from `calummoore/external-link-interaction-6rxr`, review finding 5.
- **Location:** `packages/viewer/src/shell/store_host.ts:289`, `packages/viewer/src/shell/frame_event_router.tsx:29`, `packages/viewer/src/shell/store_browser_actions.ts:48`, `packages/viewer/src/viewer/environment.ts:23`
- **Reason:** The test checks the host action that the open decision in `plans/follow-ups/scripted-frames-open-tabs-unchecked.md` chooses.

- **Terms:**
  - **Embedded viewer:** the `MoklyViewer` React component of `@mokly/viewer` that a host app, such as Mokly Cloud, renders. `viewerShellEnvironment` in `packages/viewer/src/viewer/environment.ts` builds its `embeddedHost`, whose `open` calls `window.open`. Its tab action is `openFrame` in `store_host.ts`.
  - **Standalone viewer:** the viewer that Serve and the static build use. Its tab action is `openFrame` in `store_browser_actions.ts`.
  - **`external-link` event:** the frame event that reports an activated link to another web origin.
- **Background:** `frame_event_router.tsx` calls `openFrame` for each `external-link` event and for each catalogue link with a `_blank` or named target, or a `self` target with a modified or middle activation. It drops the events of a frame that is not visible: a frame counts as visible only when it is connected and `getClientRects()` returns at least one rectangle, in `packages/viewer/src/shell/frame_inspection_controller.ts`. The standalone and embedded viewers each have their own `openFrame`. The browser spec `tests/browser/browse_navigation_security.spec.ts` checks the standalone one. The browser spec `tests/browser/frame_adapter_navigation.spec.ts` checks the probe, but it opens the tab in its own test subscriber.
- **Problem:** No test runs the embedded `openFrame`. When its body is a no-op, every test still passes. On `main` the same function already serves catalogue `_blank` and named-target links with no test.
- **Impact if no action:** A regression can stop Mokly Cloud previews from opening tabs while every check passes.
- **Root question:** Which test fails when the embedded viewer's tab action stops working for a link that a frame reports?
- **Options:**
  - **A.** Render the embedded viewer with a controlled frame adapter in a browser spec and check the real host action. Effort: Small.
  - **B.** Use the embedded-viewer browser fixture of `tests/browser/viewer.spec.ts`, `viewerFixture` in `packages/viewer/tests/browser_fixture.ts` with the `cross` option of `packages/viewer/tests/browser_entry.tsx`, with the real cross-origin adapter, and check the tab address, its opener, and the kept frame document. Effort: Small.
  - **C.** Add the journey to the Cloud app publication smoke test. Effort: Medium.
  - **D.** Add a Node test in `packages/viewer/tests` that renders `ShellStoreProvider` with an `embeddedHost` whose `open` records each call and a fake frame adapter. Send an `external-link` event and a catalogue `_blank` navigation event, and check each exact call: the URL, `"_blank"`, and `"noopener"`. Give the frame element a `getClientRects` with one rectangle, so that the router counts it as visible. Effort: Small.
  - **E.** Move the tab action into one shared function that both viewers call, with one Node test. Effort: Medium.
- **Left out:** A test that only checks the test subscriber's own `window.open` never runs the production host action.
- **Wider fix:** E. One shared tab action stops the two viewers from drifting apart.
- **Previous examples:** `plans/follow-ups/fake-store-rule-only-in-review.md` records a test that bypassed a production store.
- **Related:** `plans/follow-ups/scripted-frames-open-tabs-unchecked.md`, work that waits for the answer, because its option B or D changes what `openFrame` does. `plans/follow-ups/desktop-forged-frame-navigation-opens-browser.md` changes and tests the same `openFrame`.
- **Recommendation:** D. It is the lowest level that fails when the embedded action breaks, and it also covers the untested catalogue `_blank` path.
- **Action:** ask the user, because the test depends on the open decision in `plans/follow-ups/scripted-frames-open-tabs-unchecked.md`.
