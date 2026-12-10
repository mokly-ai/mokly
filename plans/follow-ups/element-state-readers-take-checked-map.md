# Raw element state readers skip the usage check

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  the wider fix of finding 104, option E of its check, which is option B
  here, with option C of the finding, which is option C here. The raw
  readers come from the list "Outside the scope" of review b of that round,
  and the fresh check of this item found the sixth.
- **Location:**
  - `packages/viewer/src/shell/frame_element_controller.ts:120-122`,
    `ShellFrameElementController.getState`, the element state of a frame
    that every reader gets through `registry.elements.getState`, and
    `:82-109`, `sync`.
  - `packages/viewer/src/shell/frame_element_session.ts:101-106`,
    `matchesRevision`, which says whether an element session still belongs
    to the frame's usage revision.
  - `packages/viewer/src/shell/frame_element_details.ts:49-55`,
    `checkedElements`, and `:67-76`, `sessionCheckedElements`, which calls
    `checkedElements` with the session's usage and state.
  - The six readers of the raw ready state, under `packages/viewer/src`:
    - `shell/frame_marker_elements.ts:80` (`elementMarkerMeasurement`);
    - `shell/copy_scroll.ts:83`, with its map read at `:87` (`scrollToCopy`);
    - `shell/frame_element_geometry.ts:47`, with the ready test at `:50` of
      the state that `elements.prepare(session)` returns at `:49`
      (`ShellFrameElementGeometry`);
    - `shell/frame_element_targets.ts:77-78` (`prepareFrameElements`), with
      the ready test of `frameElementRef` at `:40`;
    - `viewer/host_bridge_events.ts:75`, which passes the raw state to
      `frameElementRef`;
    - `shell/use_selection_frames.ts:65`, which passes the raw state to
      `canvasFrameStates`, which reads `elements.map.count` at
      `shell/canvas_selection_frames.ts:85-86`.
  - `packages/viewer/src/shell/frame_registry.tsx:157-164`, `changed`, and
    `packages/viewer/src/shell/frame_session_usage.ts:31-99`, `adoptUsage`.
  - `packages/viewer/src/shell/frame_element_controller.ts:138-143`,
    `preparePick`, and its caller
    `packages/viewer/src/viewer/host_bridge_element_pick.ts:126-131`, a reader
    that every option leaves as it is.
- **Reason:** Each option changes the element state that readers outside the
  diff of the branch that found the problem read, so the review fix split
  the work off.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Element state:** the state of a frame's element map in the viewer:
    `idle`, `unsupported`, `pending`, `ready` with the map, or `unavailable`.
  - **Region table:** the list `regions` of an element map, one entry for
    each usage range, with the range's kind and its instance or slot key.
  - **Checked map:** a ready map whose region table matches the frame's
    current ready usage, range for range.
  - **Usage revision:** `session.usageRevision`, which rises by one each time
    a frame adopts new usage data.
- **Background:**
  - `FrameElementState` at
    `packages/viewer/src/shell/frame_element_session.ts:24-29` types the
    element state. A new element session starts `idle`, `unsupported`, or
    `unavailable` (`initialState`, lines 61-66), never `ready`.
  - `elementMapMatchesUsage` in
    `packages/viewer/src/catalogue/element_map_usage.ts` compares the region
    table with the usage, range for range. Element numbers of another usage
    can point at wrong rows.
  - The element inspection work decided on 2026-12-08 that a ready map counts
    only when its region table matches the frame's current usage, and that
    every reader takes the map through one checked accessor. Reason: element
    numbers of another usage revision can point at the wrong rows. The rule
    rejected the raw ready state that the clicks and Escape read before.
  - Two functions give the checked map. `checkedElements(usage, elements)`
    returns the ready state only when the region table matches.
    `sessionCheckedElements(registry, session)` calls it with the session's
    guarded usage and its element state.
  - These readers call `sessionCheckedElements`, under
    `packages/viewer/src/shell`: `use_canvas_clicks.ts:68`,
    `element_box_model.ts:40` and `:49`, and `use_selected_element.ts:64`.
    These call `checkedElements` with a usage and a state that they read
    first: `canvas_hover_targets.ts:197`, `canvas_escape_step.ts:98`,
    `layers_model.ts:98`, and `elementDetailsLine` at
    `frame_element_details.ts:82`.
  - The decision names six of these readers: the clicks, the hover, Escape,
    the Layers model, the element box, and the element-details line. The
    reader of the selected element at `use_selected_element.ts:64` also
    calls the accessor, but the decision does not name it.
  - The six readers in **Location** read `registry.elements.getState`
    directly, or the result of `elements.prepare`, and take any `ready`
    state. They measure a marker's element, scroll to a copy, measure the
    elements of a highlight or a pick, prepare the elements of a host
    request, name the element of a host event, and give the canvas selection
    the element count of each frame.
  - Today no product path gives them a ready map of another usage.
    `adoptUsage` raises the usage revision at line 38, writes the usage at
    line 39, and calls `registry.changed()` in the same task, at line 42, 46,
    or 76. Its later call at line 85 comes after the frame applied the usage,
    and its call at line 95 comes after the frame failed to apply it. `changed()` runs `elements.sync()` at line 159 before it tells its
    listeners. `sync()` replaces each element session whose
    `matchesRevision()` is false, and a new element session never starts
    ready.
- **Problem:** The rule that no reader takes an element from a map of another
  usage lives in each reader, and six readers do not apply it. The registry
  order alone hides the gap. On 2026-12-08 a reviewer changed the checked
  read of the hover, the clicks, Escape, the element box, and the selected
  element to the raw state in a scratch copy, in five runs, and every viewer
  test still passed each time.
- **Impact if no action:** A later change that writes the usage without
  `registry.changed()`, or that reorders `changed()`, can make a marker, a
  copy scroll, a highlight, a host request, a host event, or the canvas
  selection use the wrong element, and no test fails. Each new reader can
  copy the raw read.
- **Root question:** Where does the rule live that no reader of a frame's
  element state takes an element from a map of another usage?
- **Options:**
  - **A.** Move each of the six raw readers onto `sessionCheckedElements`, or
    onto `checkedElements` with the session's usage. Cost: the rule stays in
    each reader, so a new reader can still read the raw state. No product
    path differs, so no test can show the change. Effort: Small.
  - **B.** Let `ShellFrameElementController.getState` return the pending
    state while the element session of a frame does not match the frame's
    usage revision, by `matchesRevision()`. Add one controller test that
    raises `session.usageRevision` without `registry.changed()` and expects
    the pending state. Every reader through `getState` then gets no ready map
    of an old revision. `ShellFrameElementGeometry` reads `getState` only for
    its early return on an unavailable map, at line 47, and takes its ready
    map from `elements.prepare` at line 49, so B must also give `prepare` the
    same check, or move that reader as A does. `preparePick` returns a state
    outside `getState` too, but its caller uses only the mount of a ready
    state, not the map, so it stays as it is. Cost: a branch that no product
    path runs today. A write of `session.usage` without a new revision
    passes the check, but `adoptUsage` is the only product writer, and it
    always raises the revision. Effort: Small.
  - **C.** Let `ShellFrameElementController.getState` return the pending
    state while the held map's region table does not match the session's
    ready usage, the test that `checkedElements` makes. The accessors then
    reduce to a read of the state. As in B, `prepare` needs the same check
    for `ShellFrameElementGeometry`, and `preparePick` stays as it is. Cost: the controller must read the
    frame's usage at each state read. The cache in `checkedElements` keeps
    the compare cheap. Effort: Medium.
- **Left out:**
  - A lint that bans `registry.elements.getState` outside one file. A new
    lint needs the user's approval, and B and C are better on every point:
    they remove the wrong case and need no exemption.
  - A test for each reader with a map of another usage. It needs a state that
    no product path makes, and the `testing` skill asks for behaviour at a
    boundary, through the entry point that real callers use.
  - Change nothing. It fails the goal, because the rule stays in each reader.
- **Wider fix:** C. It is a default that is right with no limit, so no reader
  needs its own check. B is its Small form, with the limit of a usage write
  without a new revision.
- **Previous examples:**
  - `plans/follow-ups/element-features-lack-usage-update-tests.md`: with the
    usage-update branches removed, every test passed.
  - The decision of 2026-12-08 in **Background** extended an earlier rule of
    the same work, under which a ready state whose map does not match the
    current usage counts as loading in the Layers tree, to every reader. Its
    list named the six readers of **Background** that call an accessor, and
    not the six raw readers of **Location**.
- **Related:**
  - `plans/follow-ups/valid-frame-usage-throws.md`: the same code.
    `sessionCheckedElements` calls `readyFrameUsage`, which, since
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
    the same code and state. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree)
    built its answer on 2026-12-09 and deleted the item. The Selection line
    and the Layers head now show the pending element state through
    `elementDetailsLine` of `frame_element_details.ts`, and B and C here
    return that pending state for a map of another usage revision.
  - `plans/follow-ups/viewer-mutation-check.md`: the same evidence. The
    one-line changes of the checked reads in **Problem** passed every viewer
    test, the class of break that a mutation check reports. Neither item
    waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same
    code. B and C here change the state that `evidenceOf` of
    `canvas_hover_targets.ts` keeps and checks (lines 129-151), and that
    evidence is one value of the key of the hover's target cache. Neither
    item waits for the other.
- **Recommendation:** C. It is the structural fix with no limit: every
  reader through `getState` and `prepare` gets only a checked map. B is its
  Small form, with the limit of a usage write without a new revision.
- **Action:** fix after merge, apply C, because it changes the element state
  that readers outside the diff of the branch that found it read.
