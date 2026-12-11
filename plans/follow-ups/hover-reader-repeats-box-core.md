# The hover reader repeats the box reader core

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 2:
  finding 207, with option E of its check, which is option B here.
- **Location:**
  - `packages/viewer/src/shell/canvas_hover_reader.ts:51-67` (the value, the
    listeners, the flags, the request count, `snapshot`, and `subscribe`)
    and lines 136-178 (`publish` and `measure`).
  - `packages/viewer/src/shell/frame_box_reader.ts:52-57` (the same fields),
    lines 85-90 (`snapshot` and `subscribe`), and lines 160-209 (`publish`,
    `refresh`, and `measure`).
  - `captureFrame` and `currentFrameCapture` in
    `packages/viewer/src/shell/frame_instances.ts`, the capture fence.
  - `packages/viewer/src/shell/README.md`, the paragraph that says that both
    readers share "the core of `frame_box_reader.ts`".
- **Reason:** The fix is Medium, no behaviour differs today, and the merge
  does not need it.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Box reader:** the abstract class `FrameBoxReader` in
    `frame_box_reader.ts`, which `InstanceBoxModelReader` and
    `ElementBoxModelReader` extend.
  - **Hover reader:** the class `CanvasHoverReader` in
    `canvas_hover_reader.ts`, which measures the box of the hover outline on
    the canvas.
  - **Measuring core:** the code that runs one measurement at a time, keeps
    one trailing run, counts requests, and drops a late result.
  - **Capture fence:** `captureFrame` and `currentFrameCapture`, which drop a
    result after a usage revision, a replacement, or a disposal of the
    session.
  - **Session fence:** the capture fence, a check that the session's status
    is `ready`, and a check that the session keeps the same mount.
- **Background:**
  - The box reader measures the box of a selected target on its frame. The
    hover reader measures the box of the target under the pointer. Both ask
    the frame, which answers later.
  - Commit `62ee35652` made `frame_box_reader.ts`. It took the measuring core
    out of `InstanceBoxModelReader` in `instance_box_model.ts`, so that the
    element reader could share it. The same commit added the hover reader
    with a second copy of the core.
  - Both copies keep a value with listeners and a `publish` that skips an
    equal value. Both count requests, keep an in-flight flag and a pending
    flag, and run the pending request in `finally`.
  - The `apply` closures differ. The box reader also drops a result when the
    session's status is not `ready` or its mount changed (lines 187-199). The
    hover reader checks only the request, the target, and the capture fence
    (lines 152-161).
  - The difference shows no behaviour today. Each status change calls
    `registry.changed()` at once, and the hover then counts a new request,
    which drops the late result. `frame_mount_hook.ts:210` sets the mount
    once for each session, and `frame_mount_cleanup.ts:22` deletes it in the
    same step that aborts the session.
  - One measurement at a time is needed: a cross-origin frame rejects a
    request with `limit` while 16 requests wait, as
    `docs/protocol/mokly-frame-probe-wire.md` says.
  - Two design calls of 2026-12-08 for the hover outline stay. A `geometry`
    event of its frame ends the outline of a frame hover until the next
    hover, where the box reader measures again. Since Milestone 19 of the
    element inspection plan (2026-12-09), the outline of a Layers row under
    the pointer is the exception: a `geometry` event of the row's frame
    measures that outline again, because the row still names the same layer
    (`packages/viewer/src/shell/canvas_hover_reader.ts:122-133`). The hover's measurements never go through the
    requests of a host pick (`registry.elements.inspect`), because a failed
    request can end an active pick.
  - Two tests of `packages/viewer/tests/canvas_hover_rules.test.tsx` guard
    the hover. "the pointer's moves over one element keep its outline and
    measure it once" pins one measurement for those moves. "during a host's
    element pick, a failed measurement of the element under the pointer
    shows no outline and reports no error to the pick" fails when a hover
    measurement goes through the requests of a pick.
  - `InstanceBoxModelReader` is in `instance_box_model.ts`, and
    `ElementBoxModelReader` is in `element_box_model.ts`. Each option
    reshapes both, because both extend the box reader.
- **Problem:** The hover reader holds a second copy of the measuring core, and
  the session fence of the two copies already differs. No test and no product
  path shows a difference today.
- **Impact if no action:** A fix to one fence must reach the other copy by
  hand. A later change to one reader can leave the other with a gap that no
  test shows.
- **Root question:** Where does the rule live that one measurement runs at a
  time and that a late result never shows?
- **Options:**
  - **A.** Take the measuring core into one class in a new file, which both
    readers hold. Each reader gives it a task and keeps its own fences. The
    core takes the type of its value as a parameter, because the box reader
    publishes `BoxReading` and the hover reader `CanvasHoverOutline`. Cost:
    it reshapes two readers, and the session fence keeps two homes. Effort:
    Medium.
  - **B.** Do A, and move the session fence into the core too. The core
    captures the session when a measurement starts. It drops the result
    after a newer request, a change of the capture, a status other than
    `ready`, or a new mount. Each reader adds only its target check. Cost:
    the core then serves frame sessions only. The hover gains the status and
    mount checks, which change no behaviour today, so the change adds no
    test. Effort: Medium.
  - **C.** Measure the hover box with a third subclass of `FrameBoxReader`,
    which the hover reader holds and gives each new target. `FrameBoxReader`
    takes the reading type as a type parameter. Cost: the base measures
    again at each `geometry` event and selects again at each registry change.
    A row's outline measures again at a `geometry` event, as the base does,
    but a frame hover's outline must not, and the hover must not select again
    at a registry change. So the base needs two hooks that only the hover
    uses, one of them for a frame hover alone, or the hover depends on the
    order of the listeners. Effort: Medium.
  - **D.** Derive the hover reader from `FrameBoxReader`, with hooks for the
    hover events and the claim. Cost: the base class grows hooks that one
    reader uses, and the same `geometry` conflict as C. Effort: Medium.
- **Left out:**
  - Change nothing: it fails the goal, because the rule keeps two homes.
  - Share only the store, `subscribe`, `snapshot`, and `publish`: it fails
    the goal, because the loop, the request count, and the fence keep two
    homes.
  - A test for the class: it fails the goal, because the rule keeps two
    homes. It also cannot see today's difference, because the request count
    already drops each result that the status and mount checks would drop.
  - A hover with no serial run, fenced only by its request count: it fails
    the goal, and a fast pointer then sends one request for each target,
    which can meet the limit of 16 pending requests.
  - The registry's geometry schedulers as the core
    (`frame_geometry_controller.ts:150-152` and
    `frame_element_geometry.ts:56-57`): it breaks a requirement that stays,
    because each sends its requests through `registry.elements.inspect`.
  - A status check inside the capture fence: it fails the goal. It changes
    the fence of six other files and leaves the loop in two homes.
- **Wider fix:** B. A later reader that holds the core gets the loop and the
  whole session fence, so neither can drift again.
- **Previous examples:** Before commit `62ee35652`, `InstanceBoxModelReader`
  held its own copy of the core, which that commit took out into
  `frame_box_reader.ts`.
- **Related:**
  - [layers-row-outline-outlives-row.md](./layers-row-outline-outlives-row.md): the same hover reader, `canvas_hover_reader.ts`, which a held Layers row feeds. Neither item waits for the other.
  - `plans/follow-ups/probe-error-withholds-geometry.md`: the same code. Its
    Terms entry points at `FrameBoxReader.connect` at
    `frame_box_reader.ts:93`. Under A and B, `connect` stays in
    `FrameBoxReader`, but its line can move, so the fix reads that pointer
    again. Neither item waits for the other.
  - `plans/follow-ups/follow-up-protocol-pointers-by-section.md`: the same
    code. It names `FrameBoxReader.connect` as an example with no line.
    Neither item waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same
    reader. A and B leave the target search and the event handling as they
    are. Neither item waits for the other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same code. One of its
    surviving changes of round 2 breaks the own-frame test of the `geometry`
    event in `hear` (`canvas_hover_reader.ts:122-126`), which C and D move. Its
    gap 4 lists rules of the hover reader that the two tests above guard.
    Neither item waits for the other.
  - `plans/follow-ups/element-pick-outline-waits-for-pointer.md`: the same
    reader. Under C and D, the listeners of the hover reader move into
    `FrameBoxReader`, so the start trigger of that item moves too. Neither
    item waits for the other.
  - `plans/follow-ups/box-reader-waits-across-sessions.md`: the same box
    reader core. That item changes the in-flight flag of `FrameBoxReader`,
    which the shared core here holds. Neither item waits for the other.
- **Recommendation:** B. It gives one owner also to the session fence, which A
  leaves in each reader and which already differs.
- **Action:** fix after merge, apply B, because the fix is Medium, no
  behaviour differs today, and the merge does not need it.
