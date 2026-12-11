# The Layers page names an unplanned frame

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: a new problem of the
  check of finding 401.
- **Location:** `docs/protocol/mokly-viewer-layers.md:39-43`, section "Head",
  the usage line while the frame's usage is unavailable; the canvas's frame
  plans in `packages/viewer/src/shell/canvas_frames.ts:145` (a screen's frame
  of an axis without a saved view, `view: viewOf(screen, size, scheme)`) and
  `:157-162` (`variantSetFrames`, which drops removed rows); and
  `packages/viewer/src/shell/workspace_picks.ts:6-9` (a routed removed
  variant has no frame on the set).
- **Reason:** The sentence is older than the branch that found it (commit
  `9b750d86a`), and that branch corrected only the code comment with the same
  example.

- **Terms:**
  - **Frame plan:** the canvas's record of one frame. Its `view` holds the
    frame's page.
  - **Frame that holds no page:** a frame plan with no `view`.
- **Background:**
  - The section "Head" of the Layers page says: "A frame that holds no page,
    such as the frame of a removed variant, shows this line too", where the
    line is `Component inspection is unavailable for this view.`
  - The canvas never plans a frame for a removed variant:
    `variantSetFrames` drops removed rows, and a routed removed variant has
    no frame on its set.
  - The frames that hold no page are a screen's frames of a viewport and a
    scheme without a saved view, at `canvas_frames.ts:145`.
  - The head of a frame plan without a session comes from
    `frameLayersSources` at `packages/viewer/src/shell/layers_model.ts:157`,
    which gives pending usage while the plan has a `view` and unavailable
    usage while it has none.
  - Review round 2 of pull request #797 moved that rule from
    `packages/viewer/src/shell/use_frame_layers.ts` into the model, and the
    model's module comment at `layers_model.ts:17-19` now gives the right
    example: "such as a screen's frame of a viewport or a scheme without a
    view".
- **Problem:** The page's example names a frame that the canvas never draws,
  so a reader can look for a case that does not exist and miss the one that
  does.
- **Impact if no action:** A reader or a reviewer tests the head on a removed
  variant and finds no such frame.
- **Root question:** Which frame does the Layers page give as the example of
  a frame that holds no page?
- **Options:**
  - **A.** Replace the example with the frame that exists: "such as a
    screen's frame of a viewport or a scheme that has no saved view".
    Effort: Small.
- **Left out:** Delete the example, because the reader then has no case to
  check. Only one fix is real, because the example names a case or none.
- **Wider fix:** None, because the `documentation` skill already asks a doc to
  match the code.
- **Previous examples:** The code comment of `use_frame_layers.ts`, whose rule
  the same review moved into `layers_model.ts` with the corrected example.
- **Related:**
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md):
    a weak link, the same functions. Its option D makes `screenFrames` and
    `variantSetFrames` of `canvas_frames.ts`, whose lines the **Location**
    here names, read one rule of shown views that the build and the viewer
    share. The branch that lands second updates the lines. Neither item waits
    for the other.
- **Recommendation:** A. It names the case that the code meets.
- **Action:** fix after merge, apply A, because the sentence is older than the
  branch that found it.
