# A first click on a large page stalls

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, finding 1 of the
  benchmark of the Layers tree in Milestone 19 of the element inspection plan.
- **Location:** `packages/frame/src/probe/inspection.ts:38-53` (`measure`,
  which measures every range of every component key of the page),
  `:56-68` (`refresh` and `cached`), and `:76-109` (`__hit`, which a click
  calls and which calls `cached` at line 81);
  `packages/frame/src/probe/runtime.ts:261-274` (`__highlight`, which ends the
  kept measurement and measures again); `packages/frame/src/probe/geometry.ts:65-90`
  (`covers`, with the `elementsFromPoint` call at line 77) and `:120-153`
  (`geometry`, the measure of one range); `packages/frame/src/probe/clipping.ts:152-173`
  (`hiddenByStyle`) and `:174-200` (`ancestorClip`); and
  `packages/ui/src/layers-tree/layers-scroll.ts:46-59` (`scrollRowIntoView`,
  whose read of `offsetTop` forces a layout).
- **Reason:** The cost lies in the frame's geometry code, outside the change
  of the Layers tree that measured it, and the fix needs a profile with
  readable names first.

- **Terms:**
  - **Same-origin adapter and published frame probe:** the two frame
    adapters of `@mokly/frame`. The shell uses the same-origin adapter for its
    own frames, and a published copy on another origin runs the probe script.
    Both run the geometry code under `packages/frame/src/probe/`.
  - **Measurement:** `measure` in `inspection.ts`. It reads every component
    range of the page and measures the visible boxes of each one. The frame
    keeps the result until a geometry change, a `list`, or a highlight
    request ends it, and a hover or a click reuses it.
  - **Clipped geometry:** `clippedGeometry` in
    `packages/frame/src/probe/geometry.ts`. It measures the visible boxes of
    a node, cut by its clipping ancestors and by the elements that cover it.
  - **Cover check:** `covers` in the same file. For each part of a box that
    another element could hide, it reads the browser's hit stack at the
    part's centre with `document.elementsFromPoint`.
  - **Map rows:** the elements under `body` of a view, one row each in the
    element map file that the build wrote until 2026-12-11. Since then the
    frame reports the same elements as element layers, one layer each.
  - **Long task:** a main-thread task of 50 ms or more, which the browser's
    Long Tasks API reports. The page cannot paint during it.
- **Background:**
  - In Inspect, the first canvas click selects the innermost component under
    the pointer. The frame finds it with `__hit`, which reuses the kept
    measurement or measures the whole page when none is kept. The canvas then
    draws the selection's outline, and the Layers tree marks its row.
  - Measured on 2026-12-09, with the product code of commit `5bd7f6f26`, on a
    shared machine with 4 vCPUs and Chrome 151 headless at 1440 × 900. The
    example was built with
    `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`
    and served with
    `npx mokly serve --config examples/basic/mokly.config.json --port 4951 --no-watch --sidecars 2`.
    Each run loads the entry, presses Inspect, and clicks map element 149,
    `span.mbk-shot-action`, on the Desktop · Light frame. Each time runs from
    the click's `pointerup` to the first frame with the marked row in view.
  - First run, load average 2 to 8, median of 5 runs after 1 warm-up run: on
    the three largest example views, `design/canvas/elements/selected` (882
    map rows), `design/canvas/inspect/selection/primary`, and
    `design/canvas/inspect/selection/secondary` (872 each), the first click
    selected the component `Canvas frame`. It took 128–223 ms, with medians
    of 165.7, 176.4, and 158.6 ms. On `example/screens/welcome` (35 map rows)
    it took 27.2–41.0 ms, median 32.6 ms. The second click, which selects the
    element inside, took 38.7–82.5 ms on the large views.
  - Second run, load average up to 11.9, with the Long Tasks API: the first
    clicks on the three large views took 140.8–311.2 ms, and each held one
    long task of 145–320 ms. On Welcome the first click mostly held none.
  - A CPU profile of three first clicks on `design/canvas/elements/selected`
    gave 63–87 ms to the native `elementsFromPoint` that `covers` calls, and
    78–121 ms to rendering work that no script owns. The range measure of
    `geometry`, the clip checks, and `getClientRects` took most of the rest.
    The bundle is minified (`packages/viewer/scripts/build.mjs:37` minifies
    `shell.js` with no switch), so the profile names functions only by a
    snippet of their source.
  - The Layers tree's own part was 10.7–11.8 ms, the self time of
    `scrollRowIntoView`. The canvas drew the selection in the same frame as
    the marked row in every run.
  - Every measured first click on the large views selected `Canvas frame`,
    which holds a large part of the page. The code measures every component
    range of the page at a click with no kept measurement, so a first click
    on a small component of the same page likely costs the same. Nobody
    measured that case.
- **Problem:** The first click on a large page blocks the frame for 145–320
  ms before the outline shows, because it measures the visible boxes of every
  component range of the page. The cover check, `elementsFromPoint`, and
  rendering do most of that work.
- **Impact if no action:** On large pages the first click lags in a way that
  the reader sees, in the shell and in every host that embeds the viewer.
- **Root question:** How does a first click on a large page select its
  component and show the outline without a long main-thread task?
- **Options:**
  - **A.** Build `shell.js` and the probe without minification for a profile,
    so that the profile names each function. Then cut the work that one
    measurement repeats, such as hit stacks read at many points of one box
    and covers far from the box. The boxes stay the same. Because the change
    edits `geometry.ts`, also apply the probe budget rule of "Delivery
    Constraints" in `docs/protocol/mokly-frame-probe.md`, run
    `packages/frame/tests/probe_budget.test.ts`, regenerate the contract
    fixtures with `cargo xtask mokly-fixtures`, and keep
    `packages/frame/tests/probe_elements.test.ts`,
    `tests/browser/same_origin_cover_stack.spec.ts`, and
    `tests/browser/same_origin_elements.spec.ts` passing. Then measure the
    first click again on the views above, also on a small component of a
    large view. Effort: Medium.
  - **B.** At a click with no kept measurement, measure only the ranges
    under the pointer, and measure the rest later. The highlight and the pick
    still need the whole list. Effort: Medium.
  - **C.** Draw the outline at once from the unclipped boxes, and replace it
    with the clipped boxes in a later task. The outline can show a wrong
    shape for a moment. Effort: Medium.
  - **D.** Change nothing. Effort: Small.
- **Left out:** A measurement in a worker, because a worker cannot read the
  frame's layout.
- **Wider fix:** A. It lowers the cost of each consumer of the measurement:
  the click, the hover, the highlight, the markers, and the pick.
- **Previous examples:** Commit `ab5d858c4`, "perf(frame): stop large
  published pages from hanging the frame probe" (#634), which made `geometry`
  measure each node once for all nested ranges.
  `plans/follow-ups/element-highlight-measures-twice.md`, a repeated boundary
  measurement of the element highlight.
- **Related:**
  - `plans/follow-ups/probe-highlight-double-measurement.md`: the same cost.
    It timed one full list of a page with 895 instances at 171–227 ms, and its
    option B lets a later list reuse a kept result.
  - `plans/follow-ups/frame-cover-check-follows-hits-not-paint.md`: it changes
    the rule of the same cover check, so a change there changes this cost. One
    branch can take both, and that branch measures again.
  - `plans/follow-ups/probe-nested-range-candidate-search.md`: the same
    `covers` code and the same candidate search of each box. Its option D
    keeps the cut and the hit result of each candidate, which can lower this
    cost.
  - `plans/follow-ups/frame-paint-rule-misses-css-cases.md`: the same code.
    It changes the hit filter of `covers` (`geometry.ts:81-87`) and
    `hiddenByStyle`.
  - `plans/follow-ups/frame-clip-edges-follow-containing-blocks.md`,
    `plans/follow-ups/frame-clip-ignores-clip-path.md`, and
    `plans/follow-ups/frame-clip-ignores-transforms.md`: the same clip code
    (`ancestorClip`, the clip of each cover at `geometry.ts:104`). Each of
    them changes the probe, so the change that lands second measures again.
  - `plans/follow-ups/element-highlight-measures-twice.md`: the same class,
    a geometry measurement that one action repeats.
  - `plans/follow-ups/layers-open-row-draws-every-child.md`: the same
    benchmark, and the same scroll of the marked row, whose forced layout can
    grow with the drawn rows.
  - `plans/follow-ups/layers-tree-assumes-left-to-right.md`: a weak link. Its option A changes `scrollRowIntoView` in `layers-scroll.ts` to read no direction.
- **Recommendation:** A. It keeps every box exact and helps every consumer of
  the measurement.
- **Action:** fix after merge, apply A, because the cost lies in the frame's
  geometry code outside the change of the Layers tree, and A changes no
  behaviour.
