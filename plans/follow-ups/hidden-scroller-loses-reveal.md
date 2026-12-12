# A scroll request to a hidden scroller is lost

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from review round 1 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: the wider fix C of
  finding 1, and the outside-the-scope entry on
  `packages/viewer/src/shell/workspace_panel.tsx:222` of the same review.
- **Location:**
  - `packages/viewer/src/shell/workspace_inspect.tsx:68-76`, the effect of
    `WorkspaceInspect` that scrolls Selection to its top once for each reveal
    request, while `shown` is true.
  - `packages/viewer/src/shell/workspace_panel.tsx:222`, `shown: tab === "inspect"`,
    which ignores a closed panel sheet.
  - `packages/ui/src/floating-panel/floating-panel.css:128-130`, the closed
    sheet's `display: none`, under which the tab body stays mounted.
  - `packages/ui/src/layers-tree/layers-keep.ts`, `useKeptMarkedRow`, the
    Layers tree's rule that keeps the marked row in view and waits, with its
    own `ResizeObserver`, until the rows' region has a height; and
    `packages/ui/src/layers-tree/layers-scroll.ts`, the scroll itself.
- **Reason:** The lost Selection scroll is older than the branch that found
  it, and the fix adds a shared helper to `@mokly/ui`, a Medium change that
  the review deferred.

- **Terms:**
  - **Reveal request:** a counter of the canvas selection that a selection
    which asks to show itself raises, so Inspect scrolls Selection to its top.
  - **Panel sheet:** on a phone, the bottom sheet that holds the right
    panel. Closed, it hides through CSS, and its content stays mounted.
  - **Marked row:** the Layers tree's row of the canvas selection.
  - **Pill and dock:** on a phone, the dock at the bottom of the canvas opens
    the panel sheet, and the selection pill above it names the selection and
    opens the sheet too.
- **Background:**
  - The rule: `docs/protocol/mokly-viewer-layers-layout.md`, section "Place
    And Size", and `docs/protocol/mokly-component-inspector-design.md`, section
    "Inspect", say that the details scroll apart from the tree, so a new
    selection scrolls them to the Selection section. The status line of each
    page links this item.
  - Several parts of the shell scroll once for each request, and they mark
    the request as served when they scroll. A scroller that hides with
    `display: none` has no box, so a scroll then moves nothing, and the
    request is still marked as served.
  - `WorkspaceInspect` holds a reveal request while the Inspect tab hides, and
    serves it when Inspect shows. Its `shown` is `tab === "inspect"`, which is
    true while a phone's panel sheet is closed. A tap on the canvas in
    Inspect selects while the sheet is closed, so the scroll of Selection
    runs while the details have no box, and it is not repeated when the pill
    or the dock opens the sheet.
  - The review of the Layers tree, round 1 of pull request #797 on
    2026-12-09, found the same gap in the tree: the
    marked row's scroll ran while the rows' region had no height, or before
    its ref existed, and stored the row as scrolled. The fix of that finding,
    in the same branch, keeps the marked row in view after any change of the
    rows or of the region, and acts only while the region has a height. That
    rule lives in the tree, in `useKeptMarkedRow`.
  - The sheet's open state is `store.state.sheet === "panel"` in the shell
    store (`packages/viewer/src/shell/sheets.tsx`), apart from the tab
    `store.state.panelTab`.
  - The protocol page requires that a new selection scrolls the details to
    the Selection section (`docs/protocol/mokly-viewer-layers-layout.md`,
    section "Place And Size").
- **Problem:** A scroll request that arrives while its scroller hides is
  marked as served and lost. On a phone, a selection made on the canvas with
  the sheet closed opens Inspect at the old place, and the reader does not see
  Selection. Found by a read of the code, not run.
- **Impact if no action:** Each part that scrolls on request must guard
  against a hidden scroller on its own, and the ones that do not lose their
  scroll on a phone.
- **Root question:** How does a one-shot scroll request wait until its
  scroller has a box, in every part of the shell?
- **Options:**
  - **A.** Add one reveal helper to `@mokly/ui`, as a new export: it holds a
    scroll request until its scroller has a box, observed with a
    `ResizeObserver`, and then serves it once. The Layers tree's marked-row
    scroll and `WorkspaceInspect`'s scroll of Selection use it, and the tree
    moves its own wait into the helper. The viewer depends on `@mokly/ui`, not
    the reverse, so the helper lives in the package. Add a package test of a
    request made while the scroller has no box, and a viewer test of a
    selection made while the sheet is closed. Effort: Medium.
  - **B.** Fix each place on its own: pass the sheet's open state into
    `shown`, and add a guard to the catalogue's scroll. Each new scroll on
    request needs its own guard again. Effort: Small.
- **Left out:** A native `scrollIntoView`, because it also moves the panel and
  a host's page. A sheet that keeps its layout while closed, because it
  serves only the sheet, and the helper of A serves each way to hide a
  scroller.
- **Wider fix:** A. One helper serves every scroll request that arrives while
  its scroller is hidden or not mounted yet.
- **Previous examples:** The Layers tree's marked row, in the same review. `workspace_inspect.tsx` already holds a request while the
  Inspect tab hides, after the review of the Browse and Inspect branch found
  a scroll of a hidden section.
- **Related:**
  - `plans/follow-ups/inspect-reveal-skipped-after-restore.md`: the same
    scroll of Inspect to Selection, which can skip after a restore. A fix of
    either changes the same effect. Neither item waits for the other.
  - `plans/follow-ups/catalogue-row-scroll-in-hidden-drawer.md`: the third
    request of the same kind. That item waits for the helper of A and moves
    the catalogue's scroll to it.
  - `plans/follow-ups/first-click-large-page-long-task.md`: a weak link. It
    names `scrollRowIntoView`, the marked row's scroll that A sends through
    the helper.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`: the same
    scroll model of the panel. Neither item waits for the other.
  - `plans/follow-ups/layers-tree-assumes-left-to-right.md`: a weak link. Its option A changes `scrollRowIntoView` in `layers-scroll.ts` to read no direction.
- **Recommendation:** A. One helper removes the class for the tree and for
  Selection, and the catalogue can use it next.
- **Action:** fix after merge, apply A, because the gap is older than the
  branch that found it, and the review deferred the Medium helper.
- **Done when:** a selection made while its scroller hides scrolls the
  details to Selection once the scroller shows, a test checks it, and this
  item's part of the status lines of `docs/protocol/mokly-viewer-layers-layout.md`
  and `docs/protocol/mokly-component-inspector-design.md` is gone.
