# Raw element state readers skip the usage check

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  the wider fix of finding 104, option E of its check, which is option B
  here, with option C of the finding, which is option C here. The raw
  readers come from the list "Outside the scope" of review b of that round,
  and the fresh check of this item found the sixth. Rewritten on 2026-12-11
  on the branch `calummoore/pr-add-new-index-export-json-files-fi1o`, when
  the frame's element layers replaced the element maps.
- **Location:**
  - `packages/viewer/src/shell/frame_element_controller.ts:108-110`,
    `ShellFrameElementController.getState`, the element state of a frame
    that every reader gets through `registry.elements.getState`, `:121-126`,
    `prepare`, and `:71-95`, `sync`.
  - `packages/viewer/src/shell/frame_element_session.ts:105-110`,
    `matchesRevision`, which says whether an element session still belongs
    to the frame's usage revision, and `:21-32`, `FrameElementState`.
  - `packages/viewer/src/shell/frame_element_details.ts:39-60`,
    `sameRegions`, `:62-68`, `listedElements`, and `:74-83`,
    `sessionListedElements`, which calls `listedElements` with the session's
    guarded usage and its element state.
  - The eight readers of the raw ready state, under `packages/viewer/src`:
    - `shell/frame_marker_elements.ts:104` (`markerElementDemand`) and
      `:127` (`elementMarkerMeasurement`), which plan a marker's match with
      the listed usage at `:77` (`markerPlan`);
    - `shell/frame_element_geometry.ts:55`, with the ready test at `:57` of
      the state that `elements.prepare(session)` returns at `:56`
      (`ShellFrameElementGeometry`);
    - `shell/frame_element_targets.ts:38-50` (`prepareFrameElements`), with
      its `getState` read at `:47`;
    - `shell/frame_element_inspection.ts:55` (`staleFrames`, which the
      publication step of `measureElementHighlight` runs);
    - `shell/frame_element_descriptions.ts:70` (`describeFrameElement`),
      which describes the element of a host event;
    - `viewer/inspection_element_highlight.tsx:195` (`newLayers`);
    - `shell/use_selection_frames.ts:65`, which passes the raw state to
      `canvasFrameStates`, which reads `state.layers.positions` in
      `selectedElementState` at `shell/canvas_selection_frames.ts:73-80`.
  - `packages/viewer/src/shell/frame_registry.tsx:169-175`, `changed`, and
    `packages/viewer/src/shell/frame_session_usage.ts:31-99`, `adoptUsage`.
  - `packages/viewer/src/viewer/host_bridge_element_pick.ts:115-117` and
    `packages/viewer/src/viewer/host_bridge_element_restart.ts:46`, which
    take only the mount of a ready state from `elements.prepare`, readers
    that every option leaves as they are.
- **Reason:** Each option changes the element state that readers outside the
  diff of the branch that found the problem read, so the review fix split
  the work off.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Element layers:** the list of the elements of a frame's live page that
    the frame gives with `listElements()`: each element's session id, tag,
    parent, and owner region `r-n`, under section "Element Layers" of
    `docs/protocol/mokly-frame-elements.md`.
  - **Element state:** the state of a frame's layers in the viewer: `idle`,
    `unsupported`, `pending`, `ready` with the layers, the usage that the
    frame listed them for, and the mount, or `unavailable`.
  - **Listed usage:** the `usage` of a ready element state. The viewer turns
    each owner region `r-n` of the layers into a usage range of that usage.
  - **Checked layers:** a ready state whose listed usage has the same ranges,
    kind and key for kind and key, as the frame's current ready usage. The
    test is `sameRegions`.
  - **Usage revision:** `session.usageRevision`, which rises by one each time
    a frame adopts new usage data.
- **Background:**
  - A new element session starts `idle`, `unsupported`, or `unavailable`
    (`initialState` in `frame_element_session.ts:55-60`), never `ready`. A
    list publishes `ready` only while the frame applied the session's usage
    revision (`load`, lines 185-192). The test skips that check when
    `appliedUsageRevision` is undefined (line 188). Every product mount sets
    it to 0 (`packages/viewer/src/shell/frame_mount_hook.ts:134`), so only a
    session that a test or a custom registry builds without it reaches that
    case.
  - The element inspection work decided on 2026-12-08 that a ready state
    counts only when it matches the frame's current usage, and that every
    reader takes it through one checked accessor. Reason: the owner regions
    of another usage can name wrong components. The rule rejected the raw
    ready state that the clicks and Escape read before. The change that
    replaced the element maps with the frame's layers kept the rule, with
    the listed usage in place of the map's region table.
  - Two functions give the checked layers. `listedElements(usage, elements)`
    returns the ready state only when `sameRegions` holds.
    `sessionListedElements(registry, session)` calls it with the session's
    guarded usage and its element state.
  - These readers call `sessionListedElements`, under
    `packages/viewer/src/shell`: `use_canvas_clicks.ts:68`,
    `element_box_model.ts:40` and `:49`, `use_selected_element.ts:65`,
    `copy_scroll.ts:88`, and `highlight_focus.ts:137`. These call
    `listedElements` with a usage and a state that they read first:
    `canvas_hover_targets.ts:197`, `canvas_escape_step.ts:99`,
    `layers_model.ts:95`, and `elementDetailsLine` at
    `frame_element_details.ts:95`.
  - Three more reads of `registry.elements.getState` pass the raw state on
    to `listedElements`, so this item leaves them out:
    `use_canvas_selection.ts:175` gives it to `escapeAction`, which calls
    `listedElements` at `canvas_escape_step.ts:99`; `layers_model.ts:143`
    gives it to the Layers model, which calls `listedElements` at line 95;
    and `canvas_hover_targets.ts:179` keeps it in the evidence of the hover,
    which calls `listedElements` at line 197.
  - The eight readers in **Location** read `registry.elements.getState`
    directly, or the result of `elements.prepare`, and take any `ready`
    state. They match and measure a marker's element, measure the elements
    of a highlight or a pick, prepare the elements of a host request,
    describe the element of a host event, and tell the canvas selection
    whether the layers hold the selected element. Most of them read the
    owner regions through the listed usage, so the layers and the usage of
    one state agree with each other, but not always with the current usage.
  - Today no product path gives them a ready state of another usage.
    `adoptUsage` raises the usage revision at line 38, writes the usage at
    line 39, and calls `registry.changed()` in the same task, at line 42, 46,
    or 76. Its later calls at lines 85 and 95 come after the frame applied
    the usage or failed to apply it. `changed()` runs `elements.sync()` at
    line 171 of `frame_registry.tsx` before it tells its listeners. `sync()`
    replaces each element session whose `matchesRevision()` is false, and a
    new element session never starts ready.
- **Problem:** The rule that no reader takes layers of another usage lives
  in each reader, and eight readers do not apply it. The registry order
  alone hides the gap. On 2026-12-08 a reviewer changed the checked read of
  the hover, the clicks, Escape, the element box, and the selected element
  to the raw state in a scratch copy, in five runs, and every viewer test
  still passed each time. The change to the frame's layers renamed the
  accessor and kept the same split.
- **Impact if no action:** A later change that writes the usage without
  `registry.changed()`, or that reorders `changed()`, can make a marker, a
  highlight, a host request, a host event, or the canvas selection use the
  owner regions of an older usage, and no test fails. Each new reader can
  copy the raw read.
- **Root question:** Where does the rule live that no reader of a frame's
  element state takes layers of another usage?
- **Options:**
  - **A.** Move each of the eight raw readers onto `sessionListedElements`,
    or onto `listedElements` with the session's usage. Cost: the rule stays
    in each reader, so a new reader can still read the raw state. No product
    path differs, so no test can show the change. Effort: Small.
  - **B.** Let `ShellFrameElementController.getState` return the pending
    state while the element session of a frame does not match the frame's
    usage revision, by `matchesRevision()`. Add one controller test to
    `packages/viewer/tests/frame_elements_load.test.ts` that raises
    `session.usageRevision` without `registry.changed()` and expects the
    pending state. Every reader through `getState` then gets no ready
    state of an old revision. `ShellFrameElementGeometry` reads `getState`
    only for its early return on a failed list, at line 47, and takes its
    ready state from `elements.prepare` at line 50, so B must also give
    `prepare` the same check, or move that reader as A does. The pick start
    and the pick restart take only the mount of a ready state, so they stay
    as they are. Cost: a branch that no product path runs today. A write of
    `session.usage` without a new revision passes the check, but
    `adoptUsage` is the only product writer, and it always raises the
    revision. Effort: Small.
  - **C.** Let `ShellFrameElementController.getState` return the pending
    state while the listed usage does not match the session's ready usage,
    which `readyFrameUsage` gives (`frame_instances.ts:187-192`), the test
    that `listedElements` makes. The accessors then reduce to a
    read of the state. As in B, `prepare` needs the same check for
    `ShellFrameElementGeometry`, and the pick start and restart stay as they
    are. Cost: the controller must read the frame's usage at each state
    read. The cache in `sameRegions` keeps the compare cheap. Effort: Medium.
- **Left out:**
  - A lint that bans `registry.elements.getState` outside one file. A new
    lint needs the user's approval, and B and C are better on every point:
    they remove the wrong case and need no exemption.
  - A test for each reader with layers of another usage. It needs a state
    that no product path makes, and the `testing` skill asks for behaviour at
    a boundary, through the entry point that real callers use.
  - Change nothing. It fails the goal, because the rule stays in each reader.
- **Wider fix:** C. It is a default that is right with no limit, so no reader
  needs its own check. B is its Small form, with the limit of a usage write
  without a new revision.
- **Previous examples:**
  - `plans/follow-ups/element-features-lack-usage-update-tests.md`: with the
    usage-update branches removed, every test passed.
  - The decision of 2026-12-08 in **Background** extended an earlier rule of
    the same work, under which a ready state that does not match the current
    usage counts as loading in the Layers tree, to every reader. Its list
    named six readers that call an accessor, and not the raw readers of
    **Location**.
- **Related:**
  - `plans/follow-ups/valid-frame-usage-throws.md`: the same code.
    `sessionListedElements` calls `readyFrameUsage`, which, since
    2026-12-08, reads malformed usage as unavailable. A, B, and C keep that
    call. Neither item waits for the other.
  - `plans/follow-ups/element-features-lack-usage-update-tests.md`: the same
    class, rules of a usage update that no test runs. Neither item waits for
    the other.
  - `plans/follow-ups/workspace-presentation-copies-usage-guard.md`: the same
    class, a reader that writes out a shared usage rule again in place of
    the one guard. Neither item waits for the other.
  - `plans/follow-ups/element-limit-failure-spreads-to-shared-reads.md`: the
    same code. `elementMarkerMeasurement` and `ShellFrameElementGeometry` are
    readers here and the shared measurement there. The edits do not
    conflict. Neither item waits for the other.
  - `plans/follow-ups/element-highlight-measures-twice.md`: the same code.
    Its option B makes `ShellFrameElementGeometry` own the target
    measurement, and B and C here give the `prepare` read of that class the
    same check, or A moves it. One change of that class can serve both.
    Neither item waits for the other.
  - [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md):
    the same code and state. The milestone of the element inspection work
    that built the Layers tree in Inspect built its answer on 2026-12-09 and
    deleted the item. The Selection line
    and the Layers head now show the pending element state through
    `elementDetailsLine` of `frame_element_details.ts`, and B and C here
    return that pending state for layers of another usage revision.
  - `plans/follow-ups/viewer-mutation-check.md`: the same evidence. The
    one-line changes of the checked reads in **Problem** passed every viewer
    test, the class of break that a mutation check reports. Neither item
    waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same
    code. B and C here change the state that `evidenceOf` of
    `canvas_hover_targets.ts` keeps and checks (lines 178-199), and that
    evidence is one value of the key of the hover's target cache. Neither
    item waits for the other.
  - `plans/follow-ups/element-details-line-names-no-cause.md`: the same
    code. `elementDetailsLine` of `frame_element_details.ts` reads the
    element state through `listedElements`, and that item changes the line
    that it gives. Neither item waits for the other.
  - `plans/follow-ups/element-highlight-returns-after-pending-call.md`: the
    same code. `newLayers` of `inspection_element_highlight.tsx` is one of
    the raw readers here, and that item changes what the highlight does
    after a failed list. Neither item waits for the other.
  - `plans/follow-ups/scroll-relists-after-a-failed-list.md`: the same reads.
    Its option D adds a plain read of the element state beside `prepare`,
    which can be the checked reader here. Neither item waits for the other.
  - `plans/follow-ups/element-position-changes-with-scroll.md`: the same
    readers. `describeFrameElement` and `elementMarkerMeasurement` read the
    raw state here. Neither item waits for the other.
  - `plans/follow-ups/failed-lists-leave-element-markers.md`: the same lines.
    Option D there relies on what `getState` and `prepare` give to `measure`
    at `frame_element_geometry.ts:55-56`. Neither item waits for the other.
  - `plans/follow-ups/element-highlight-stores-matches.md`: the same readers.
    Option B there removes the guard that reads `newLayers`. Neither item
    waits for the other.
- **Recommendation:** C. It is the structural fix with no limit: every
  reader through `getState` and `prepare` gets only checked layers. B is its
  Small form, with the limit of a usage write without a new revision.
- **Action:** fix after merge, apply C, because it changes the element state
  that readers outside the diff of the branch that found it read.
