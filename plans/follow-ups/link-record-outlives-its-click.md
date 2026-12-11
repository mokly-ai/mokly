# Navigation without its click restores an old selection

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  the first new problem of the check of finding 104, with option F of that
  check, which is option B here.
  Updated on 2026-12-10 from the branch `calummoore/zoom-performance-g5ml`, whose protocol edits moved the cited lines. Updated on 2026-12-11 on the branch `calummoore/pr-add-new-index-export-json-files-fi1o`, when the frame's element layers replaced the element maps and their runtime check: the case of a failed element check is gone.
- **Location:**
  - `packages/viewer/src/shell/use_canvas_clicks.ts:48-81`, the frame event
    listener of `useCanvasClicks`: the record `click` at lines 48-50, the
    restore at a `navigation` event at lines 52-57, the reset at each `click`
    event at line 59, and the new record at line 74.
  - `packages/frame/src/probe/runtime.ts:153-180`, `activate`, which sends the
    `click` event only under the condition at lines 175-176, and the
    `navigation` event at line 178. Line 277 sets `active` while the frame's
    highlight mode is not `off`.
  - The test of the record in
    `packages/viewer/tests/canvas_element_clicks.test.tsx`, "a navigation takes
    back only the selection of its own click: after a click that keeps the
    selection, or that a host pick takes, the earlier click's selection
    stays".
  - `docs/protocol/mokly-viewer-selection-canvas.md:180-181`, the rule that a
    selection made in Inspect stays while the Browse tab or Changes shows.
  - `docs/protocol/mokly-frame-elements.md:97-100`, section "Element Under The
    Pointer": in mode `highlight` or `pick`, a click outside the highlighted
    keys sends no event, and a click with neither a key nor an element sends
    no event. Option C changes this rule.
  - `packages/viewer/src/shell/frame_highlight_modes.ts:1-9` and `:84-86`,
    which keep the frames of a highlight in mode `off` while the Browse tab
    shows.
- **Reason:** The code before the branch that found the problem kept the
  record in the same way, and that branch changed only the reset of the
  record at each click.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Link record:** the canvas selection from before the latest click that
    selected, with that click's frame session, which `useCanvasClicks` keeps.
  - **Marked link:** a link of the page that the frame's link rules follow,
    under `docs/protocol/mokly-frame-link-navigation.md`.
  - **Highlight mode:** the frame mode that `highlight(keys, mode)` sets:
    `off`, `highlight`, or `pick`.
- **Background:**
  - In Inspect, an unmodified click on a link selects, and the link does not
    follow. A modified or a middle click on a marked link selects nothing and
    follows the link. On a mount without the optional `inspect` method, each
    click follows its link. The section "Clicks By Tab" of
    `docs/protocol/mokly-viewer-selection-canvas.md` states these rules.
  - For a click that follows a link, the probe sends a `click` event and then
    a `navigation` event, in one call (`runtime.ts:175-178`).
  - `useCanvasClicks` drops the record at each `click` event, and sets a new
    one when that click selects. At a `navigation` event of the record's
    session, it restores the record's selection and drops the record. So a
    link's navigation takes back the selection of its own click.
  - A host's instance pick sets the highlight mode `pick` in every tab
    (`packages/viewer/src/shell/frame_inspection_controller.ts:242`). A host's
    element pick sets mode `off` and turns on the frame's element pick
    (`packages/viewer/src/viewer/host_bridge_element_pick.ts:136` and
    `:156-173`). In Inspect and in
    Changes, Highlight components sets `pick`, and a host's instance highlight
    sets `highlight`. While the Browse tab shows, both of these keep the frames
    in mode `off`. In a mode other than `off`, the probe reports only the hits
    on a highlighted component.
  - The probe sends the `click` event only when the hit names an instance key,
    or, while the highlight mode is `off`, an element. Since 2026-12-11 a
    click on any element with a layer names that element by its session id,
    so in mode `off` each link click sends a `click` event. It sends the
    `navigation` event in every case.
  - So a link's navigation comes with no `click` event in one case: a link
    outside every highlighted component while a highlight mode is on. That
    holds in the Browse tab only during a host's instance pick, and in
    Inspect and Changes also under Highlight components or a host's instance
    highlight. Until 2026-12-11 a link outside every component while the
    frame's element check failed was a second case.
  - Commit `62ee35652` of the branch that found this problem recorded the
    rule of the record as a design call of 2026-12-08 in
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md): "A navigation restores only the selection
    before the latest click, when that click selected." No protocol page
    states it. That plan goes with its pull request, whose description then
    keeps the call.
- **Problem:** A navigation that no `click` event comes before still restores
  the selection from before an earlier Inspect click. For example, the reader
  selects the Toolbar in Inspect, opens the Browse tab while a host runs an
  instance pick, and follows a link outside every highlighted component. The
  navigation restores the selection from before the Toolbar click, which
  breaks the rule that a selection made in Inspect stays while the Browse
  tab shows.
- **Impact if no action:** In a rare case, a reader loses the selection made
  in Inspect after following a link in the Browse tab, and Inspect then shows
  an older selection.
- **Root question:** How does a link's navigation take back only the
  selection of its own click?
- **Options:**
  - **A.** Restore only while the canvas is in Inspect. A navigation in the
    Browse tab or in Changes then keeps the selection. Cost: in Inspect, a
    modified click on a link outside every highlighted component under
    Highlight components still sends no `click` event, so its navigation still restores the record of an
    earlier click. Effort: Small.
  - **B.** Do A, and pair the record with the next event of its frame only:
    any other event of the record's session drops it. Add a case with a
    `hover` event between the click and the navigation, and a case of a
    navigation in the Browse tab. B relies on the probe, which sends a click
    and its navigation in one call, so no other event comes between them.
    No protocol page states when a navigation restores the selection, so B
    changes code behaviour and no page. It narrows the design call of
    2026-12-08 in **Background**, and the branch that applies B records the
    new rule as a design call. Cost: it changes the behaviour of a rare case. Effort:
    Small.
  - **C.** Let the probe send a `click` event for every activation that it
    lets navigate, also with no instance key and no element, so that each
    navigation follows its own click. Cost: it changes when the frame sends a
    message, the version 7 click event, and the rule of
    `docs/protocol/mokly-frame-elements.md:178-181`, so only Cal, the
    maintainer who answers the decisions of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md),
    can answer it. It also needs a probe build, a check of the probe's script
    budget (`docs/protocol/mokly-frame-probe.md:102-110`), and new contract
    fixtures. Effort: Medium.
- **Left out:**
  - A navigation event that names its click. It changes a frame message, as C
    does, and C needs no new field.
  - Drop the record after a time. A timer guesses the gap between two
    events, and B pairs the two events by their order, so B is better on
    every point.
  - Change nothing. It fails the goal, because the rule of the Browse tab
    breaks.
- **Wider fix:** B. The record then belongs to one click, whatever activation
  the probe sends no `click` event for.
- **Previous examples:** Before the branch that found this problem, the
  reset of the record came after an early return for a click with no
  instance key (`packages/viewer/src/shell/use_canvas_selection.ts:208` at
  commit `e5871be8f`). A click that selected nothing then kept the record of
  an earlier click, so its link could undo the earlier click. That branch
  moved the reset to the start of each `click` event.
- **Related:**
  - `plans/follow-ups/inspect-reveal-skipped-after-restore.md`: the same code,
    the restore of the link record. That item keeps Inspect's scroll to
    Selection right after a restore, and B here changes when a restore
    happens. Neither item waits for the other.
  - `plans/follow-ups/frame-pick-cancels-unreported-clicks.md`: the same
    `activate` code of the probe. That item asks how a frame keeps its links
    working while no listener receives the clicks of a pick or a highlight,
    and C here changes when the probe sends a `click` event. If both items
    take a probe change, one probe change can serve both. Neither item waits
    for the other.
  - The same cause, before 2026-12-11: before the runtime check passed, a
    click outside every component sent no event. For that click, Cal chose option A of
    [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md)
    on 2026-12-04: Inspect shows that element details are loading. He did
    not choose its option E, which changed the version 6 click event, as C
    here does. Milestone 19 of the element inspection plan built the last
    part of A on 2026-12-09 and deleted the item. Since 2026-12-11 no
    runtime check exists, and such a click names its element.
  - `plans/follow-ups/changes-click-on-gated-set-untested.md`: the same code.
    Its **Location** names `use_canvas_clicks.ts:58-80`, the listener that B
    changes. Neither item waits for the other.
  - `plans/follow-ups/valid-frame-usage-throws.md`: a weak link, the same
    listener. Its usage read reads malformed usage as unavailable since
    2026-12-08, and B here keeps that read. Neither item waits for the
    other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same case. Its gap 6 is
    the case of **Previous examples** here: a record kept after a click that
    selected nothing. Neither item waits for the other.
  - `plans/follow-ups/frame-mode-clears-lack-one-owner.md`: the same cause.
    A failed clear there leaves a frame in its old instance mode, so a link
    outside the highlighted keys sends no `click` event, and its navigation
    restores an old record here. Neither item waits for the other.
- **Recommendation:** B. It closes the case in every tab, at Small effort,
  and it changes no frame message.
- **Action:** fix after merge, apply B, because the problem is outside the
  scope of the review that found it: the code before that branch kept the
  record in the same way, and B narrows the design call of the record that
  the branch wrote.
- **Done when:** A navigation that no click comes before restores no older selection, and the status line of `docs/protocol/mokly-viewer-selection-canvas.md` is gone.
