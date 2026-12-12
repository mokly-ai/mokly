# Hover target cache lists its inputs by hand

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 2:
  option E of the check of finding 206, the wider fix that the fix round
  split off. Facts updated on 2026-12-11 on the branch
  `calummoore/pr-add-new-index-export-json-files-fi1o`, when the frame's
  element layers replaced the element maps.
- **Location:**
  - `packages/viewer/src/shell/canvas_hover_targets.ts:87-137`,
    `CanvasHoverTargets.find`: the key `from` at lines 104-114, the compare at
    lines 117-119, and the call of the rule at lines 120-133. The file header
    at lines 1-11 describes the cache.
  - `packages/viewer/src/shell/canvas_hover.ts:51-99`, `canvasHoverTarget`,
    the rule whose argument the cache would keep.
  - `packages/viewer/src/shell/canvas_hover_targets.ts:204-218`,
    `sameFoundTarget`, which compares the evidence of two found targets.
- **Reason:** The change keeps the behaviour, and the branch that found it
  had no review round left after its second fix round, so the change waits
  for a branch whose review sees it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Hover outline:** the outline over the target under the pointer: what an
    Inspect click selects, or in every tab the element that a host's element
    pick offers.
  - **Target cache:** the last target that `CanvasHoverTargets.find` found,
    kept with the values that it found that target from.
  - **Claim:** the one inspection that holds the canvas's frames: `workspace`
    for Highlight components, `highlight` for a host's highlight, or `pick`
    for a host pick.
- **Background:**
  - The rule of the hover outline is `canvasHoverTarget` in
    `canvas_hover.ts`. It reads only its argument: the frame, the key and the
    element of the `hover` event, the selection, the frame's listed layers, the
    usage ranges, the canvas mode of the shown tab, the wide layout, the
    claim, and whether a host's element pick runs on the frame.
  - `CanvasHoverReader` in `canvas_hover_reader.ts` calls
    `CanvasHoverTargets.find` at each `hover` event. It calls it again when
    the selection, the shown tab, the layout, the claim, or the frame's usage
    or element state changes while the pointer rests. While the pointer
    rests on a Layers row, it calls `CanvasHoverTargets.findRow` in place of
    `find`. `findRow` applies the row rule `rowHoverTarget` of
    `canvas_hover.ts` at each call and keeps no target cache.
  - `find` keeps the last target with an array `from` of nine values: the
    frame, the key, the element, the evidence, the claim, the pick, the mode,
    the selection, and the layout. When each value is the same by `===`, it
    returns the kept target with the newest event. Otherwise it runs the rule
    again.
  - The cache exists because, for a key with copies, `clickCopy` reads the
    owner region of the element in the frame's listed layers and walks the
    ranges that hold it (`canvas_click_copy.ts:52-55`), and the pointer's
    moves over one element send many `hover` events.
  - The evidence is the session's usage and listed layers, which
    `evidenceOf` keeps (lines 178-199) with its own hand-listed key, because the session
    changes in place.
  - On 2026-12-08 a reviewer of the branch above changed one line at a time
    in a scratch copy at commit `9d6b9f536`. With the claim left out of
    `from`, a host pick that starts under a resting pointer kept the old
    outline. With the mode left out, a tab change under a resting pointer
    kept the outline in the Browse tab or in Changes. The whole viewer Node
    suite passed under both changes.
  - The second fix round of that review added a test that fails under each
    of these two changes: "a host pick that starts under the resting pointer
    ends the outline of an instance" in
    `packages/viewer/tests/canvas_hover_rules.test.tsx`, and "the hover
    outline under a resting pointer shows in Inspect, and a new render in the
    Browse tab, then in Changes, shows none" in
    `packages/viewer/tests/workspace_selection_modes.test.tsx`.
- **Problem:** The key of the target cache repeats each input of the rule by
  hand. An input that the rule gains later and that the key leaves out keeps
  a stale outline, and no test fails until someone writes a test for that
  input. Two such one-line breaks passed every viewer test before the tests
  above.
- **Impact if no action:** A later change can give the rule an input that the
  key lacks. The outline then stays on an old target while the pointer rests,
  and no test fails.
- **Root question:** How does the hover outline follow each change of an
  input that its rule reads, also an input that the rule gains later?
- **Options:**
  - **A.** Replace the array `from` with a memo of the whole argument of
    `canvasHoverTarget`. `find` builds the argument first. It keeps the last
    argument and its target, and compares each field of the new argument
    with `===`. Keep the check of `evidence.ready` before the memo. On a hit,
    return the kept target with the newest hover and the newest evidence,
    because `sameFoundTarget` compares the evidence. Add one sentence to the
    file header. Cost: about 15 changed lines. A field that is a new function
    or object at each call makes the memo always miss, which is safe but
    slow. The change keeps the behaviour, so it adds no test. Effort: Small.
  - **B.** Delete the target cache, and keep the evidence cache. No key can
    then leave out an input. Cost: the rule runs again at each `hover` event,
    so for a key with copies `clickCopy` walks the holding ranges at each
    pointer move.
    The sentence of the file header on the pointer's moves goes. Effort:
    Small.
  - **C.** Write the class test of the tab and claim rules that
    `plans/follow-ups/canvas-tab-rules-lack-a-class-test.md` (option B) and
    `plans/follow-ups/escape-under-host-highlight-untested.md` (option C)
    propose, with the hover outline as a column. Go through the cells under
    one resting hover. Cost: it catches a left-out tab or claim, but not an
    input that the rule gains later. It is a test for a class, which the user
    decides in those items. Effort: Medium.
- **Left out:**
  - Change nothing: it fails the goal, because the key stays hand-listed.
  - A memo inside `canvasHoverTarget`: A is better on every point. A memo in
    the rule's module shares one slot between all canvases, so it misses
    more, and it gives a pure function state.
  - A memo package from npm: A is better on every point. It adds a
    dependency for about 15 lines.
- **Wider fix:** A. The key is the argument, so each input that the rule
  reads is in the key, also an input that it gains later.
- **Previous examples:**
  - The two breaks in **Background**.
  - `FrameBoxReader.selectTarget` in
    `packages/viewer/src/shell/frame_box_reader.ts:122-145` compares a
    hand-listed set of fields of the session.
- **Related:**
  - `plans/follow-ups/element-pick-outline-waits-for-pointer.md`: the same
    code. The pick is one value of the key. A puts it in the memo but adds no
    trigger, so that item still needs its own fix. Neither item waits for the
    other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same evidence. The two
    breaks of **Background** are among its surviving changes. Its option C
    detects the class, and A here removes these two breaks. Neither item
    waits for the other.
  - `plans/follow-ups/canvas-tab-rules-lack-a-class-test.md` and
    `plans/follow-ups/escape-under-host-highlight-untested.md`: a competing
    detection fix, option C here. Either answer can stand alone.
  - `plans/follow-ups/hover-reader-repeats-box-core.md`: the same reader. Its
    shared measuring core leaves `find` as it is. Neither item waits for the
    other.
  - `plans/follow-ups/element-state-readers-take-checked-map.md`: the same
    code. Its options B and C change what `registry.elements.getState`
    returns. `evidenceOf` keeps its evidence on that state (line 186) and
    calls `listedElements` at line 197, so a fix there changes the evidence
    of the key. Neither item waits for the other.
  - `plans/follow-ups/valid-frame-usage-throws.md`: a weak link. `evidenceOf`
    reads the usage guard at line 189, and that item changes `frameUsage`
    under the guard, not the key here. Neither item waits for the other.
- **Recommendation:** A. It puts each input that the rule reads into the key,
  and it keeps the cache that saves the walks of `clickCopy`.
- **Action:** fix after merge, apply A, because it changes source code that
  no review round of the branch that found it would see.
