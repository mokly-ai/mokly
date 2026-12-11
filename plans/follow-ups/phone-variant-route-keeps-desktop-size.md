# A phone variant route keeps the desktop size

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/element-inspection-browse-and-inspect-62jf`, Milestone 18 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell): finding F1 of the implementor of the phone sheet pan.
- **Location:**
  - `packages/viewer/src/shell/canvas_live_frame.tsx:61-70`, `sizeListener`, which measures each document of a component frame once its session is ready, and line 103, where a component frame gets it.
  - `packages/viewer/src/shell/canvas_frame_size.ts:37-43`, `componentFrameSize`, and lines 50-58, `measuredFrameSize`, which give the desktop size when the measurement has no box.
  - `packages/viewer/src/shell/workspace_selection_view.tsx:65-72`, `nominalSize`, and line 98, `measured`, the record of measured sizes of the canvas selection.
  - `packages/viewer/src/shell/canvas_workspace.tsx:54-61`, `frameSize`, the same rule for the drawn frames.
  - `docs/protocol/mokly-shell-device-chrome.md`, section "Canvas Frames", which says that a component's frame holds its document at the document's own size.
- **Reason:** The problem predates the branch that found it: a run of 2026-12-08 shows the same wrong size on that branch's base, so it is not a defect of that branch's own changes.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Compact layout:** the shell's layout below its 900px breakpoint, where the canvas shows one frame at a time.
  - **Variant set:** a component's section on the canvas, with a row for the component's own example and a row for each saved variant.
  - **Measurement:** the read of the box of a document's content after the document loads (`contentBox` of the frame's mount), which gives a component frame its size.
  - **Desktop size:** 1280 × 800 CSS pixels, which a component frame holds while it has no measurement.
- **Background:**
  - In the compact layout, the entry bar above the canvas holds a frame picker, a native select named `Frame`.
  - Each row of a variant set is its own catalogue entry with its own route, such as `/view/example/components/action/secondary/`.
  - The section "Canvas Frames" of `docs/protocol/mokly-shell-device-chrome.md` says that a component's frame holds its document at the document's own size.
  - `sizeListener` measures each document of a component frame once its session is ready, and drops the size when the frame has loaded another document by then. `measuredFrameSize` gives the desktop size for an adapter without the measurement, a failed measurement, and a document without content.
  - The drawn frames take their size from `frameSize` in `canvas_workspace.tsx`, and the canvas selection takes it from `nominalSize` in `workspace_selection_view.tsx`. Each reads its own record of measured sizes, by the key of the frame, and gives the desktop size to a frame without a measurement.
  - In the compact layout the canvas hides each frame but the picked one, and a hidden cell has `display: none` (`packages/ui/src/canvas-section/canvas-section.css`).
  - On 2026-12-08 a script ran the example catalogue at 390 × 844 and used the entry bar's `Frame` picker. For each step it read `offsetWidth × offsetHeight` of the shown `iframe[data-workspace-frame]` 2.5 s after the frame's load. The results:

    | Build                                                                                     | Direct load of `/view/example/components/action/secondary/` | Pick `Disabled · Light` from that page | Direct load of `/view/example/components/action/disabled/` |
    | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------- |
    | `calummoore/json-data-views-mm0d` at commit `a203ab735`, where a page load opens Inspect  | 141 × 86                                                    | 1280 × 800                             | 148 × 86                                                   |
    | `calummoore/element-inspection-browse-and-inspect-62jf` at commit `707eff312`, Browse tab | 141 × 86                                                    | 1280 × 800                             | 148 × 86                                                   |
    | The same commit, Inspect tab, with the panel sheet open and with it closed                |                                                             | 1280 × 800, and the frame was not held |                                                            |

  - So the problem predates the branch `calummoore/element-inspection-browse-and-inspect-62jf`. That branch's hold, which keeps a frame's page from input in Inspect until its Inspect state applies, does not cause it: the frame was not held in the Inspect run.
  - An earlier run on that branch found that a route through a saved variant's row in the Browse tab's Variants list gives the same 1280 × 800.
  - A possible cause, which nobody checked: the newly routed frame loads its document while its cell is still hidden, so the measurement finds no box and the frame keeps the desktop size until its next load.
- **Problem:** After a route between the variants of a set in the compact layout, through a Variants row or the frame picker, the newly shown frame keeps the desktop size 1280 × 800, while a direct load of the same route measures its content. The frame and its selection marks are then drawn far too large.
- **Impact if no action:** On a phone, a reader who moves between the variants of a component sees each new variant drawn at the desktop size, with a wrong size tag, until a reload.
- **Root question:** How does a component frame that a route between variants shows in the compact layout get its measured size, as on a direct load?
- **Options:**
  - **A.** Keep the code, and state in the section "Canvas Frames" that a component frame that a route shows in the compact layout can keep the desktop size until a reload. Effort: Small.
  - **B.** Find the step where the measurement does not reach the frame's size: the measurement itself, `sizeListener`, or the records of measured sizes. Fix it there, for example by measuring a frame again when its cell shows if its measurement found no box. Add a browser test to `tests/browser/canvas_compact.spec.ts` at 390 × 844 that picks `Disabled · Light` from `/view/example/components/action/secondary/` and expects the measured size. Effort: Medium.
  - **C.** Measure each component frame again whenever it becomes the picked frame of the compact layout, whatever its earlier measurement. It also covers a cause in the records, at the cost of one more measurement for each pick. Add the same browser test. Effort: Medium.
- **Left out:** A reset of a frame to the desktop size at each change of its document, because that is option A of `plans/follow-ups/component-frames-keep-stale-size.md`, which covers a different case: a frame that keeps an old measured size, not one that has no measurement.
- **Wider fix:** C. Every frame that the compact layout picks then shows a measured size, whatever made the earlier measurement fail.
- **Previous examples:** The error document of a failed story filled its frame and measured 1280 × 800. `plans/follow-ups/component-frames-keep-stale-size.md` records that case and its fix in its Background.
- **Related:**
  - [predates-claims-unchecked-on-base.md](./predates-claims-unchecked-on-base.md): the process rule that this item's first text lacked: a run on the base before an item says that a problem predates the branch. Neither answer depends on the other.
  - [component-frames-keep-stale-size.md](./component-frames-keep-stale-size.md): the same code, `frameSize`, `nominalSize`, and `sizeListener`. That item asks at which size a component frame lays out its next document, while this item asks why a new frame gets no measurement. A fix of either must keep the rule of the other.
  - [phone-frame-pick-keeps-old-panel.md](./phone-frame-pick-keeps-old-panel.md): the same frame picker of the compact layout. Neither answer depends on the other.
- **Recommendation:** B. The cause is not known yet, and a fix at the cause keeps one measurement for each document.
- **Action:** fix after merge, apply B, because the problem predates the branch that found it, and under the process rule that Cal chose on 2026-12-05 for the element inspection work, a review finding that is not a defect of the milestone's own changes goes to a follow-up item for after the merge.
- **Done when:** A route between the variants of a set in the compact layout measures the shown frame as a direct load does, and the status line of `docs/protocol/mokly-shell-device-chrome.md` no longer names the variant route.
