# Frame links inside shadow roots are missed

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from `calummoore/external-link-interaction-6rxr`, review finding 8 and one problem outside the scope.
- **Location:** `packages/frame/src/navigation/external.ts:41`, `packages/frame/src/probe/links.ts:10`, `packages/frame/src/adapters/same_origin_navigation.ts:52`, `packages/viewer/src/previews/read_only.ts:41`, `docs/protocol/mokly-frame-link-navigation.md` (External Links), `tests/browser/frame_adapter_navigation.spec.ts`, `tests/browser/browse_navigation_security.spec.ts`
- **Reason:** Only links inside a mockup's open shadow roots meet the problem, and the fix also changes catalogue-link handling that is on `main`.

- **Terms:**
  - **Open shadow root:** a component's own DOM tree. A listener outside it sees the component's host element as the event target, and reads the inner nodes only through `event.composedPath()`.
  - **External link:** an unmarked link of a mockup page to another web origin. The viewer opens it in a new tab, under the External Links section of `docs/protocol/mokly-frame-link-navigation.md`.
  - **Logical link:** a catalogue link that the author marks for Mokly navigation. The build marks it with `data-mokly-link` in Serve and the static build, and with `data-mokly-frame-probe-link` for the frame probe. The build marks only links that it parses, which includes links inside declarative `<template shadowrootmode>` contents but not links that a component script creates.
- **Background:** Mokly finds the activated link of a frame click in three places. They are `externalLinkActivation` in `packages/frame/src/navigation/external.ts`, `probeNavigation` in `packages/frame/src/probe/links.ts`, and `classifyLocalActivation` in `packages/frame/src/adapters/same_origin_navigation.ts`. Each one calls `closest` on `event.target`. The viewer's read-only preview guard in `packages/viewer/src/previews/read_only.ts` already walks `event.composedPath()`.
- **Problem:** For a link inside an open shadow root, a document listener sees the component host as `event.target`, so `closest` never reaches the link. That is DOM event retargeting. External links there therefore load inside the frame. Logical links inside declarative shadow roots do not navigate the shell. Nobody ran this case in a browser. The evidence is the DOM standard and the code.
- **Impact if no action:** A mockup built from web components shows the broken preview for its external links, and its logical links inside declarative shadow roots do nothing in the shell.
- **Root question:** How does every frame link lookup find the link that the reader activated, also behind an open shadow boundary?
- **Options:**
  - **A.** Walk `event.composedPath()` in `externalLinkActivation` only, and add a browser case with an external link inside an open shadow root. Effort: Small.
  - **B.** Share one path walker between the external-link lookup and the read-only preview guard, and keep each caller's own link rule. Effort: Medium.
  - **C.** Add one `activatedLink(event, doc, matches)` helper under `packages/frame/src/navigation/` that walks `event.composedPath()`. Use it in all three frame lookups. Add one sentence to `docs/protocol/mokly-frame-link-navigation.md`: links in open shadow roots count, and links in closed shadow roots stay frame-owned. Add browser cases for an external link and a logical link inside an open shadow root, in `tests/browser/frame_adapter_navigation.spec.ts` and `tests/browser/browse_navigation_security.spec.ts`. This also fixes logical-link behaviour on `main`. Script-created links carry no marker, so they stay out of logical-link handling either way. Effort: Medium.
- **Left out:** One listener per shadow root needs lifecycle tracking and finds nothing more. Links in closed shadow roots cannot be found from outside the root without patching `attachShadow`, which changes the page.
- **Wider fix:** C. No frame link handler then reads `event.target` for the link.
- **Previous examples:** Commit `f23c37696` moved the read-only preview guard in `packages/viewer/src/previews/read_only.ts` from `closest` to `composedPath()` for the same reason.
- **Related:** `plans/follow-ups/canceled-external-link-clicks-open-tabs.md` moves the external-link lookup to a late listener. Build the path walk into whichever listener its chosen option uses. `plans/follow-ups/logical-links-ignore-page-cancellation.md` changes the logical-link lookup that option C also changes, in `packages/frame/src/probe/runtime.ts`.
- **Recommendation:** C. It fixes the shared cause in all three lookups inside one package.
- **Action:** fix after merge, apply C, because only open shadow roots meet the problem. No user decision is needed: the External Links rule already covers every unmarked link whose owner document is the frame document, which includes links in shadow roots, so C makes the code meet it. The sentence about closed roots states a browser limit, not a new choice.
