# Changes drawings skip the check slot

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/adding-agents-panel-plan-brrd`, found while Milestone 24 of the agents panel redrew the right panel.
- **Location:** `PublishedChanges` in `docs/mockups/src/screens/product/viewer/published-panel.tsx:39`, and `packages/app/src/viewer/bar.tsx:146-155`.
- **Reason:** The drawings of the Changes tab are not part of the agents panel work, so a separate branch fixes them.

- **Terms:**
  - **`changesStart`:** the one host slot of the viewer's Changes tab. The cloud puts its Mokly check card there.
  - **Host slot:** content that a host gives to `@mokly/viewer`. The cloud's own focus and style rules apply inside it.
- **Background:** The cloud app passes its check card to the viewer as the Changes tab's `changesStart` slot (`packages/app/src/viewer/bar.tsx:146-155`). The cloud mockups draw the Changes tab with `PublishedChanges` in `published-panel.tsx`. The agents panel mockups of Milestone 24 drew their tab content inside a host slot, because the responsive test failed without one.
- **Problem:** `PublishedChanges` draws the check card straight in the tab, not inside a host slot, so the drawing does not match the structure that the app renders. The Milestone 24 mockup session found this and did not check every Changes drawing.
- **Impact if no action:** A test or a style rule that depends on the slot can pass on the drawings and fail in the app.
- **Root question:** How do the Changes drawings show the check card in the same slot that the app uses?
- **Options:**
  - **A.** Draw the check card inside a `changesStart` host slot in `PublishedChanges`, as the agents tab draws its content. Effort: Small.
  - **B.** Change nothing, and note in the mockup README that the drawings flatten the slot. Effort: Small.
- **Left out:** No third approach, because the drawing either uses the slot or does not.
- **Wider fix:** A.
- **Previous examples:** The `hostTab` slot of the agents panel drawings, commit `18ee2fa0f`.
- **Recommendation:** A. The drawings then show the structure that the app renders.
- **Action:** fix after merge, apply A, because the fix is outside the scope of the agents panel branch.
