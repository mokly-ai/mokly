# Escape under a host highlight is untested

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  the new problem of the check of finding 103, which the review listed as
  outside the scope.
- **Location:**
  - `packages/viewer/src/shell/canvas_escape.ts:40-44`, the `escape` step of
    `useCanvasEscape`, which does nothing while the claim is `workspace` or
    `pick` (line 42).
  - `packages/viewer/tests/canvas_shell_keys.test.tsx:23`, the test "Escape
    from inside a frame clears a selected frame in Inspect and in the Browse
    tab, and Highlight components, a host pick and Changes keep it", whose
    loop at line 32 checks only the claims `workspace` and `pick`.
  - `packages/viewer/src/shell/frame_inspection_types.ts:5`,
    `ShellInspectionKind`, the three claim kinds.
  - `packages/viewer/src/shell/canvas_click_selection.ts:79-91`,
    `claimClicks`, the switch over the claim kinds of the click rule.
  - `packages/viewer/src/shell/canvas_hover.ts:75-78`, the pick branch of
    `canvasHoverTarget`, which compares the claim with `"pick"` by hand.
- **Reason:** The branch that found the gap changed only the header comment
  of `canvas_escape.ts`, so the gap was outside the scope of its review.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Claim:** the one inspection that holds the canvas's frames: `workspace`
    for Highlight components, `highlight` for a host's highlight, or `pick`
    for a host pick.
- **Background:**
  - The section "Clicks By Tab" of
    `docs/protocol/mokly-viewer-selection-canvas.md` says that Escape ends
    Highlight components or a host pick first and keeps the selection.
    Otherwise Escape steps up the selection in Inspect, and clears a selected
    frame in the Browse tab.
  - No rule lets Escape end a host's highlight. So under the claim
    `highlight`, Escape steps up the selection as it does with no claim.
  - `useCanvasEscape` reads the active claim at each Escape and returns early
    only for `workspace` and `pick`.
  - The click rule reads the same claim kinds through `claimClicks`, an
    exhaustive switch, so a new claim kind fails the typecheck there until it
    has a rule. The Escape step compares two kinds by hand, and the hover
    outline compares one: under the claim `pick`, `canvasHoverTarget` shows
    only the outline of a host's element pick (`canvas_hover.ts:75`).
- **Problem:** No test presses Escape under the claim `highlight`. A change
  that adds `highlight` to the early return at `canvas_escape.ts:42`, so that
  Escape changes no selection while a host highlights, passes every test.
- **Impact if no action:** A later change can stop Escape while a host
  highlights an instance or an element, for example for a comment, and the
  gate stays green.
  The reader then cannot step up or clear the selection with Escape.
- **Root question:** How does the suite prove what Escape does under each
  claim kind?
- **Options:**
  - **A.** Add the claim `highlight` to the test at
    `canvas_shell_keys.test.tsx:23`: under that claim, Escape clears the
    selected frame and the claim stays. Effort: Small.
  - **B.** Do A. Then hold the rules of each claim kind in one typed record
    beside `ShellInspectionKind` in `frame_inspection_types.ts`: whether the
    claim takes the click, whether a click selects components only, and
    whether the claim ends first at Escape, and whether the hover shows only
    a pick outline. `claimClicks`, `useCanvasEscape`, and the pick branch of
    `canvasHoverTarget` read the record, so a new claim kind needs a value for
    each rule before the typecheck passes. Cost: it changes the claim test of
    Escape, which has no defect now. Effort: Medium.
  - **C.** Add the claim axis to the class test that
    `plans/follow-ups/canvas-tab-rules-lack-a-class-test.md` asks for: one
    table of each tab and each claim kind, for the click, the hover outline,
    and Escape. Cost: a test of a class of rules, which needs the user's
    approval in that item. Effort: Medium.
- **Left out:**
  - A lint that rejects a comparison with a claim kind outside one file. It is
    a new lint, which needs the user's approval, and it needs exemptions for
    the pick lifecycle in
    `packages/viewer/src/shell/canvas_hover.ts`,
    `packages/viewer/src/shell/frame_inspection_controller.ts`,
    `packages/viewer/src/viewer/host_bridge_pick.ts`, and
    `packages/viewer/src/viewer/host_bridge_evidence.ts`. B removes the hand
    comparison instead.
  - Change nothing. It fails the goal, because a break of the rule passes the
    gate.
- **Wider fix:** B. One typed record gives every claim kind a value for each
  rule, so the click, the hover outline, and Escape cannot drift apart, and a
  new kind cannot skip a rule.
- **Previous examples:** On 2026-12-08 the same review found that the click
  and the hover outline each wrote the claim rule out, and that no test gave
  them the claim `highlight`: with `|| claim === "highlight"` added to the
  components-only test of both, every viewer test still passed. The fix made
  `canvasClickSelection` the one entry point of the click rule, with the
  switch `claimClicks`, and added a case with that claim to
  `packages/viewer/tests/canvas_hover_target.test.ts`.
- **Related:**
  - `plans/follow-ups/instance-pick-end-leaves-highlight-mode.md`: the same
    code. Its recommended option E adds the hand comparison
    `inspection.getSnapshot().active?.kind === "workspace"`. B here moves
    each rule of a claim kind into one typed record, so that comparison
    would read the record, and the lint under **Left out** would have to
    exempt it. Neither item waits for the other.
  - `plans/follow-ups/shell-input-target-repeated.md`: the same code, a weak
    link. Its **Location** names `useCanvasEscape` at `canvas_escape.ts`,
    whose claim test A covers and B changes. Neither item waits for the
    other.
  - `plans/follow-ups/changes-click-on-gated-set-untested.md`: the same
    harness. Only its option B adds an Escape check, one case, in a new test
    built from `fakeAdapter` and `renderInShell` of
    `packages/viewer/tests/canvas_frame_fixture.tsx`.
    `packages/viewer/tests/canvas_shell_keys.test.tsx`, where A here adds a
    case, imports the same fixture. The cases do not conflict. Neither item
    waits for the other.
  - `plans/follow-ups/tag-picker-ignores-frame-input.md`: the same code, a
    weak link. That item names `useCanvasEscape` in `canvas_escape.ts` as the
    listener that frame Escapes reach, and B here changes how that listener
    reads the claim. Neither item waits for the other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same class of evidence.
    A mutation check reports a one-line break such as a claim kind added to
    the early return of Escape. Neither item waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same class
    test. Its option C is option C here, and the claim is one value of the
    key of the hover's target cache. Neither item waits for the other.
  - `plans/follow-ups/element-pick-outline-waits-for-pointer.md`: the same
    code. Both items change the pick branch of `canvas_hover.ts:75-78`: B
    here moves it onto a typed record, and B there moves the pick's frames
    into the claim. Neither item waits for the other.
  - `plans/follow-ups/canvas-tab-rules-lack-a-class-test.md`: a shared wider
    fix with option C here. If the user chooses the class test there, add the
    claim axis to that item, and C here goes with it. A does not wait for
    that answer.
- **Recommendation:** B. It is the structural fix: one typed record holds
  the claim rules of the click, the hover outline, and Escape, and it
  includes the test case of A.
- **Action:** fix after merge, apply B, because the gap is outside the scope
  of the review that found it, and B reaches files outside its diff.
