# Catalogue maximum ignores the right panel

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review round 1. The
  finding check of the wide host tab finding found it outside the review
  scope.
- **Location:**
  - `packages/viewer/src/shell/nav_resize.ts:92-113`,
    `useNavigationBounds`, which sets the maximum, and `:73-78`, and
    `packages/viewer/src/shell/store_actions.ts:100` and `:188`, which clamp
    the width to it.
  - `docs/protocol/mokly-shell-design-navigation.md:13-14`, which states the
    bounds: "from 192px to 480px without exceeding half the viewport". The
    code takes half the viewer root's width, not half the viewport.
- **Reason:** The fix changes a bound that a protocol page states and needs Re-triaged on 2026-12-12: it changes a shared skill, a gate, a test policy, or behaviour that `origin/main` ships, so Cal decides it after the first merge of the agents work into `main`.
  a minimum stage width that no page gives, so it waits for the owner.

- **Terms:**
  - **Catalogue:** the floating panel at the canvas's left edge. The reader
    can drag its edge to resize it.
  - **Right panel:** the floating panel at the canvas's right edge. On
    Inspect, the viewer's own first tab, it is 312px wide, or 284px below
    73.75rem.
  - **Stage:** the part of the canvas between the catalogue and the right
    panel. Fit, the viewer's control that sizes the previews to the room,
    places them in it.
  - **Side panel:** `slots.sidePanel`, host content beside the canvas, with
    a width that the host sets.
- **Background:** `useNavigationBounds` sets the catalogue's maximum width to
  half the viewer root's width, at least 192px and at most 480px. The root's
  width includes a host side panel. Each inset of the stage is its panel's
  width, an 8px margin and an 8px gap, so the stage loses each panel's width
  and 16px.
- **Problem:** The maximum ignores the right panel and the side panel. A
  900px window with a 240px side panel gives a 660px canvas, and the
  catalogue can grow to 450px. With Inspect's 284px panel, the stage is
  660 − 466 − 300, below zero.
- **Impact if no action:** A reader who widens the catalogue in an embedded
  viewer with a side panel can lose the whole stage on Inspect, until they
  narrow it again.
- **Root question:** How wide can the catalogue grow so that the stage
  keeps usable room beside both panels?
- **Options:**
  - **A.** Compute the maximum from the canvas's width, not the root's:
    leave Inspect's right panel width, both 16px insets, and a minimum
    stage. The owner sets the minimum stage width. Update the bound in
    `mokly-shell-design-navigation.md`. With the current tab's width in
    place of Inspect's, A becomes option D of
    `plans/follow-ups/host-tab-width-can-hide-the-stage.md`. Effort: Medium.
  - **B.** One layout for the whole canvas: one calculation sizes the
    catalogue, the stage and the right panel, each with a minimum, and the
    panels become sheets when the minimums do not fit. It also covers a wide
    host tab. Effort: Large.
- **Left out:** A lower fixed maximum: it wastes room in a wide window and
  still fails with a side panel. Fewer than three approaches are real,
  because the bound either reads the room or one layout owns all widths.
- **Wider fix:** B. One calculation owns every width of the canvas.
- **Previous examples:** None found. The bound came with commit
  `b5c9f07dc`.
- **Related:**
  - `plans/follow-ups/host-tab-width-can-hide-the-stage.md`: the same loss
    of the stage while a host tab is current. Its option E is this item's
    option B, and its option D is this item's option A with the host tab's
    width. A choice there can settle this item.
  - `plans/follow-ups/compact-sheet-width-beside-side-panel.md`: the same
    rules. Option B here makes the panels sheets when the minimums do not
    fit, so it meets that item's width question.
- **Recommendation:** A. It fixes the loss on Inspect at Medium effort and
  leaves the larger layout choice to the host tab item.
- **Action:** decide after merge, because option A changes the catalogue bound that `mokly-shell-design-navigation.md` states on `origin/main`, and it needs a minimum stage width that no requirement gives.
  that `mokly-shell-design-navigation.md` states, and no user decision
  covers that change.
