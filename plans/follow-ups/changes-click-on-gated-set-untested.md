# Clicks in Changes on gated sets are untested

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-23, from the branch
  `calummoore/m12-variant-rows-lifecycle-qne8`.
  Updated on 2026-12-10 from the branch `calummoore/zoom-performance-g5ml`, whose protocol edits moved the cited lines.
- **Location:**
  - `packages/viewer/src/shell/workspace.tsx:77-104`: the `mode` ref, its
    getter, the set gate, and the shown tab. The canvas mode of that tab
    comes from `useWorkspaceSelection` at
    `packages/viewer/src/shell/workspace_selection_view.tsx:104`, and line 159
    of `workspace.tsx` writes it to the ref.
  - `packages/viewer/src/shell/workspace_picks.ts:28-37`: `useWorkspacePicks`
    takes `mode` and returns the canvas's frames.
  - `packages/viewer/src/shell/use_canvas_clicks.ts:58-80`, the frame click
    of `useCanvasClicks`, which `useCanvasSelection` runs. Line 69 asks the
    getter.
  - `packages/viewer/src/shell/use_canvas_selection.ts:171-180`, `escape` of
    `useCanvasSelection`: the Escape step, which asks the getter.
  - `packages/viewer/src/shell/canvas_active_frame.ts:115-117`, the canvas's
    one Escape listener, through `useCanvasEscape` of
    `packages/viewer/src/shell/canvas_escape.ts`. It asks `escape`, which
    `packages/viewer/src/shell/workspace_selection_view.tsx:165` gives as
    `onEscape`.
  - `packages/viewer/src/shell/canvas_modes.ts`: `clickSelects`,
    `canvasClears`, `tabCanvasMode`, and `workspaceCanvasMode`, the rules of
    each tab. `tabCanvasMode` gives the host's tab of an embedding app the
    rules of Inspect, so a click selects there too while the host's tab
    stays shown.
  - `packages/viewer/src/shell/comparison_eligible_frames.ts:184-201`: the set
    gate, `comparisonOffered`.
  - `tests/browser/right_panel_tabs.spec.ts:132-161`, the test "in Changes a
    click on a frame selects nothing, and the canvas draws no selection": the
    only test of a click in Changes.
  - `tests/helpers/comparison_catalogue.ts:24-27` and `:74-80`: the Tag set.
  - `docs/protocol/mokly-viewer-selection-canvas.md:145-151`, section "Clicks By Tab": the click rule.
- **Reason:** The click rule holds today, and its guard test needs a new unit
  harness that renders the whole workspace.

- **Source:** Implementation.
- **Category:** Test.

- **Terms:**
  - **Variant set:** a component's section on the canvas. It has a row for the
    component's own example and a row for each saved variant. Each row is its
    own catalogue entry.
  - **Set gate:** the rule that a variant set offers its Changes tab and its
    compare modes while any shown row compares, whichever row the route names.
  - **Gated set:** a variant set whose Changes tab comes from the set gate
    alone. Changes does not list the routed entry, and the routed entry does
    not compare, but another shown row does.
  - **Shown tab:** the tab of the right panel that the workspace draws,
    Browse, Inspect, or Changes. `shownPanelTab` in
    `packages/viewer/src/shell/right_panel.tsx` shows Changes only where the
    workspace has a Changes tab, and Inspect only where it has an Inspect
    tab.
- **Background:**
  - A click on a canvas frame selects an instance while Inspect or a host's
    tab shows, as `tabSelects` in `packages/viewer/src/shell/right_panel.tsx`
    says. In
    Changes, a click on a frame selects nothing, and the canvas draws no
    selection. "Clicks By Tab" in
    `docs/protocol/mokly-viewer-selection-canvas.md` states this rule.
  - The set gate is a decision of 2026-11-23. "Screen controls" in
    `docs/protocol/mokly-changes-controls.md` states it. Each shown row decides
    its own comparison, and a row that does not compare keeps Current. A
    screen, and a removed component or variant, keep the rule of their own
    shown views.
  - Before the set gate, the routed entry alone decided the Changes tab. The
    tab showed when Changes listed the entry or when the entry's own shown
    views were eligible.
  - Since the set gate, the workspace knows its shown tab only after the
    canvas's frames, because the gate counts the shown rows that compare.
    `useWorkspacePicks` in `packages/viewer/src/shell/workspace_picks.ts`
    returns those frames. It also takes `mode`, which gives the canvas rules
    of the shown tab.
  - So `mode` is a getter, `() => CanvasMode`. `useCanvasSelection` in
    `packages/viewer/src/shell/use_canvas_selection.ts` takes it.
    `useCanvasClicks` in `packages/viewer/src/shell/use_canvas_clicks.ts`
    calls it when a frame click arrives. The `escape` function of the
    selection calls it when the canvas's Escape arrives. The canvas's one
    Escape listener, `useCanvasEscape` in
    `packages/viewer/src/shell/canvas_escape.ts`, which `useCanvasActiveFrame`
    runs, calls `escape`. A click selects only while the getter returns
    `inspect` (`clickSelects` in `packages/viewer/src/shell/canvas_modes.ts`).
    Escape acts on a selected frame in the Browse tab, on every selection in
    Inspect, and on nothing in Changes (`canvasClears`). Where it acts, it
    steps the selection up one level (`escapeAction` in
    `packages/viewer/src/shell/canvas_escape_step.ts`), which clears a
    selected frame.
  - `packages/viewer/src/shell/workspace.tsx` computes the shown tab after the
    set gate. At line 159 it writes to a ref, `mode`, the canvas mode of the
    shown tab, which `useWorkspaceSelection` computes at
    `workspace_selection_view.tsx:104`. A removed entry gets the mode of Changes in every tab
    (`workspaceCanvasMode`). The getter reads that ref. A comment at lines
    77-79 says why.
  - The Serve comparison fixture in `tests/helpers/comparison_catalogue.ts`
    holds the Tag set, `components/tag`. Its own example and its Plain variant
    are unmodified, and its Bold variant changed. The fixture's second commit
    removes its Old tag variant, which the canvas does not show.
  - Changes does not list `components/tag`, so only the set gate gives the Tag
    route its Changes tab. The test "a variant set whose routed row has no
    comparison offers the Changes tab and compares its changed rows" in
    `tests/browser/serve_comparison_rows.spec.ts` checks that tab.
  - In Changes, a click that selects nothing shows nothing. So a browser check
    gets no signal that the click arrived.
- **Problem:** No deterministic test sends a click on a frame while Changes
  shows on a gated set. The only test of a click in Changes runs on the screen
  `screens/changed`, where the old and the new tab rules agree. That test is
  "in Changes a click on a frame selects nothing, and the canvas draws no
  selection" in `tests/browser/right_panel_tabs.spec.ts`.
- **Impact if no action:** A later change can compute the mode from the old
  rule, the routed entry alone, and pass every test. A click in Changes
  then selects an instance on the Tag set.
- **Root question:** How does a test prove that a click on a frame selects
  nothing while Changes shows on a gated set?
- **Options:**
  - **A.** Add a browser check on the Tag set. It opens Changes, clicks
    Plain's frame, opens Inspect, and expects an empty Selection section. It
    relies on a margin of time between the click and the change of tab.
    Effort: Small.
  - **B.** Add a unit test that renders the workspace on a gated set with a
    fake frame adapter. It sends a frame click and an Escape while Changes
    shows. It then checks that the click selected nothing and that Escape kept
    the earlier selection. The harness is new, because no test renders
    `ComponentWorkspace` yet. It can start from `fakeAdapter` and
    `renderInShell` in `packages/viewer/tests/canvas_frame_fixture.tsx`, which
    `packages/viewer/tests/canvas_shell_keys.test.tsx` uses to send frame
    events. Its data can follow `shown` and `variant` in
    `packages/viewer/tests/comparison_eligible_frames.test.ts`, which add rows
    that compare to the Action set, whose own row does not. Effort: Medium.
  - **C.** Change nothing, and keep the comment in `workspace.tsx`. Risk: a
    later change that computes the mode from the routed entry alone passes
    every test, and a click in Changes then selects an instance on a gated
    set. Effort: Small.
- **Left out:**
  - A check that clicks a frame and changes the tab at once, because the click
    can arrive after the change.
  - A test of `useCanvasSelection` alone, because
    `packages/viewer/tests/canvas_shell_keys.test.tsx` already gives it a
    getter, through `Selection` in
    `packages/viewer/tests/canvas_shell_keys_fixture.tsx`, and the risk is
    the value that `workspace.tsx` gives.
  - A refactor that knows the shown tab before the canvas's frames, because
    the set gate needs those frames, and a test must still check the rule.
- **Wider fix:** None. The getter already reads the same shown tab that the
  right panel draws, and B catches a later change that splits them.
- **Previous examples:** None found.
- **Related:**
  - [canvas-tab-rules-lack-a-class-test.md](./canvas-tab-rules-lack-a-class-test.md): the same tab rules. Its option B checks each rule for each tab as one class. Neither answer depends on the other.
  - [tag-picker-ignores-frame-input.md](tag-picker-ignores-frame-input.md)
    changes the same Escape handling: `useCanvasEscape` in
    `canvas_escape.ts`, which asks `escape` in `use_canvas_selection.ts`. Its
    test can share the workspace harness that this item adds.
  - [evidence-cards-share-state-across-a-variant-set.md](evidence-cards-share-state-across-a-variant-set.md):
    the same `workspace.tsx`, whose lines 99-104 decide which tab holds the
    evidence, and a shared fix. Each option of that item needs a viewer test
    that renders `ComponentWorkspace` on a variant set with loaded details.
    Build one harness for both. `renderPublicationShell` at
    `packages/viewer/tests/refresh_shell_fixture.tsx:84` takes the details
    and renders the standalone shell, so the harness of B can start from it.
  - [flaky-right-panel-tab-memory.md](flaky-right-panel-tab-memory.md):
    the same spec file, `tests/browser/right_panel_tabs.spec.ts`, where another
    test of the right panel's tabs fails now and then.
  - [inspect-reveal-skipped-after-restore.md](./inspect-reveal-skipped-after-restore.md):
    the same code, the frame click listener of `useCanvasClicks` in
    `use_canvas_clicks.ts`, and `useWorkspacePicks` in `workspace_picks.ts`,
    which its option C changes. The harness of B here can send the frame
    clicks that a test of that item needs. Neither answer depends on the
    other.
  - [valid-frame-usage-throws.md](./valid-frame-usage-throws.md): the same
    code. The frame click at `use_canvas_clicks.ts:58-80` reads the frame's
    usage through the guard at lines 68 and 70. Since 2026-12-08 the guard
    reads malformed usage as unavailable, and that item makes `frameUsage`
    give one result shape. Neither answer depends on the other.
  - [escape-under-host-highlight-untested.md](./escape-under-host-highlight-untested.md): the same harness, `renderInShell` of `packages/viewer/tests/canvas_frame_fixture.tsx`, which `packages/viewer/tests/canvas_shell_keys.test.tsx` imports. Its option A adds an Escape case under a host's highlight to `canvas_shell_keys.test.tsx`, and B here adds one Escape check in a new test built from the same fixture. The cases do not conflict. Neither item waits for the other.
  - [canvas-escape-skips-checkbox-inputs.md](./canvas-escape-skips-checkbox-inputs.md): a weak link. It changes which shell targets `useCanvasEscape` skips, the listener that the Escape of B here reaches. Its test needs only `ActiveCanvas` of `packages/viewer/tests/canvas_active_frame_fixture.tsx`, so it does not wait for the harness of B. Neither item waits for the other.
  - [viewer-mutation-check.md](./viewer-mutation-check.md): the same class in the viewer canvas. Its mutation run would report a change of the mode rule that every test passes. Neither item waits for the other.
  - [link-record-outlives-its-click.md](./link-record-outlives-its-click.md): the same code, the listener of `useCanvasClicks` at `use_canvas_clicks.ts:58-80`, whose link record its option B changes. Neither item waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md): a weak link, the same file at other lines. Its option D moves `shownViews` of `comparison_eligible_frames.ts`, which picks the views of the frames that the set gate `comparisonOffered` counts, to one rule that the build and the viewer share. A gated set of the test of B here keeps its Changes tab only while that rule shows a row that compares. Neither item waits for the other.
  - [affected-view-check-has-two-copies.md](./affected-view-check-has-two-copies.md): a weak link, the same file at other lines. Its option A moves the copy of `affectedViewShown` in `comparison_eligible_frames.ts`, which `rowDecision` calls for the rows whose frames the set gate `comparisonOffered` counts, to one shared function. The decision of each row stays the same. Neither item waits for the other.
- **Recommendation:** B. It is the only option that checks the workspace's own
  value without a margin of time.
- **Action:** fix after merge, apply B, because it needs a new unit harness and
  the risk is a future regression, not a defect today.
