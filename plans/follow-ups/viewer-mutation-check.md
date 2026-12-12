# One-line viewer breaks pass every test

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  option F of the check of finding 4, the shared detection fix of findings
  2, 3, 4, 102, 103, and 104 of that round. Options C and D here are its
  report-only and gate forms, and option B here is option E of that check.
  Updated on 2026-12-09 from the branch `calummoore/json-data-views-mm0d`,
  review round 5: the cases of findings 602 and 701, option E, and the
  narrowed **Wider fix**. Facts updated on 2026-12-11 on the branch
  `calummoore/pr-add-new-index-export-json-files-fi1o`, when the frame's
  element layers replaced the element maps.
- **Location:** `packages/viewer/src` and `packages/ui/src`, the code that a
  mutation run would change. `package.json`, the dev dependencies and the
  scripts that a check would add. `scripts/verification/node-execution.mjs`,
  which builds the `tsx --test` command of `npm test`, and the `test` scripts
  of `packages/viewer/package.json` and `packages/ui/package.json`, which run
  `tsx --test tests/*.test.ts tests/*.test.tsx`. `xtask/`, the suites of
  `cargo xtask check`, for option D. The `testing` skill of the shared skills
  repository `Firna-AI/skills`, for options B and E.
- **Reason:** Each option but A waits for the user: B and E change a shared
  skill, C adds a check that is a test for the class, which the user decides, and D
  also adds a gate.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Mutation run:** a tool run that changes one condition or value of the
    code at a time, runs the tests, and reports each surviving change.
  - **Surviving change:** a change of a mutation run that every test still
    passes.
- **Background:**
  - On 2026-12-08 two reviewers of the branch above changed one line at a
    time in scratch copies of `packages/viewer` at commit `62ee35652`, and
    ran the whole viewer Node suite after each change.
    - In the first copy, the suite had 1,116 tests. The copy with no change
      passed all of them, and a control change failed the expected test.
    - In the second copy, the suite had 1,108 tests, and 1,107 passed with
      and without each change. `styles.test.ts` failed in both, because the
      copy lacked `packages/viewer/scripts/styles.mjs`. Two control changes
      failed four tests.
  - The surviving changes fall into six gaps, one rule of the viewer each:
    1. The wiring of the Selection section of an element, in the first copy:
       - The element took the title of the routed entry in place of the
         variant of its own frame.
       - The element's `id` never reached the section.
       - Each source kind but one became a fixed value.
    2. The placement and the gating of the hover outline, in the first copy:
       - The outline took its box before the cut to its frame.
       - It drew before the selection, so the selection's name tag covered
         its own.
       - The workspace told it that the layout is always wide.
       - The workspace ignored the rule that a removed entry draws no hover.
    3. The element-details line of Selection, in the first copy: the line
       never gave "unavailable".
    4. Six rules of the hover reader, in the second copy:
       - It measured again at each `hover` event of one target.
       - It took the event's boxes of a key with one copy after a usage
         revision.
       - It measured through the request path of a host pick.
       - It read the raw ready element state in place of the checked map.
       - A removed entry took the canvas mode of its tab
         (`workspaceCanvasMode` in
         `packages/viewer/src/shell/canvas_modes.ts:26-31`, which no test
         calls).
       - It was told that the layout is always wide.
    5. The claim rule of the click and the hover, in the second copy:
       `|| claim === "highlight"` in the components-only test of both made a
       host's instance highlight select components only.
    6. The link record and the checked map, in the second copy:
       - The click listener kept the record of an earlier click after a click
         that selected nothing, so a link's navigation took back the earlier
         click's selection.
       - The click, Escape, the element box, or the selected element read the
         raw ready element state, in four runs.
  - In each case the viewer suite gave the same result as with no change.
  - The fix round of that review added a test for each change whose break a
    reader or a host can see. The changes with no visible effect, such as the
    removed-entry rule and the checked-map reads, still pass every test.
    On 2026-12-11 the frame's listed layers replaced the element maps. The
    checked reads now go through `listedElements` of
    `packages/viewer/src/shell/frame_element_details.ts`, and the raw reads
    of the ready element state stay.
  - The `testing` skill already asks each new test to fail under the break
    that it guards. The reviewers found these gaps only because they ran the
    breaks by hand.
  - On 2026-12-08 the reviewers of round 2 of the same branch changed one line
    at a time in a scratch copy of `packages/viewer` at commit `9d6b9f536`,
    the tree after the fixes of round 1. Each of these six changes passed the
    whole viewer Node suite:
    - The frame check of the click rule went. The case uses the Badge, copy
      `r-3` of the fixture `GALLERY` in
      `packages/viewer/tests/layers_pages_fixture.ts`, on two frames whose
      keys the tests give, `mobile-light` and `desktop-light`
      (`packages/viewer/tests/canvas_click_copy.test.ts`). With the Badge
      selected on `mobile-light`, a click on the same Badge on
      `desktop-light` then selected an element of that frame. It must select
      the Badge.
    - The frame check of the hover's comparison with the selection went. The
      hover outline then hid over that Badge on `desktop-light`, where a click
      selects it.
    - A `geometry` event of another frame ended the hover outline. Only an
      event of the hover's own frame may end it.
    - The target cache of the hover left the claim out of its key. A host pick
      that starts under a resting pointer then kept the old outline.
    - The target cache of the hover left the shown tab out of its key. A tab
      change under a resting pointer then kept the outline in the Browse tab
      or in Changes.
    - The workspace always gave the hover the Inspect mode. The outline then
      showed in the Browse tab and in Changes, where no click selects. A
      reading of the code says that the browser spec at
      `tests/browser/viewer_element_selection.spec.ts:115` very likely fails
      under this change in the Browse tab. Nobody ran it.
  - The second fix round of that review added a test that fails under each
    of these six changes, in `packages/viewer/tests`:
    - `canvas_click_copy.test.ts`: "a selection on another frame is no
      selection for a click: a click on the same copy of the same key selects
      that copy on the click's frame".
    - `canvas_hover_target.test.ts`: "a selection on another frame is no
      selection for the outline: over the same copy of the same key it shows
      that copy on the hover's frame".
    - `canvas_hover_frames.test.ts`: "a geometry event of the other frame
      keeps the outline, and one of the outline's own frame ends it".
    - `canvas_hover_rules.test.tsx`: "a host pick that starts under the
      resting pointer ends the outline of an instance".
    - `workspace_selection_modes.test.tsx`: "the hover outline under a
      resting pointer shows in Inspect, and a new render in the Browse tab,
      then in Changes, shows none", for the last two changes.
  - Review round 1 of pull request #797, on the branch
    `calummoore/element-inspection-layers-tree-m19-igr2` on 2026-12-09, found
    more one-line breaks that passed every test at commit `bc42e859b`:
    - Finding 104: in the `geometry` branch of `hear` in
      `packages/viewer/src/shell/canvas_hover_reader.ts:122-133`, a change
      back to `event.type === "geometry" && own`, so that a `geometry` event
      no longer measures a Layers row's outline again. And a deletion of
      `claim === "pick"` in `rowHoverTarget` at
      `packages/viewer/src/shell/canvas_hover.ts:120`, so that a row's
      outline shows during a host's pick. Also no test checked that a row's
      outline stays under a host's `highlight` claim or the `workspace`
      claim of Highlight components, so a guard widened to every claim
      passed too.
    - Finding 105: `watch: false` for a host's layer, or a deleted
      `MutationObserver` in `useDrawnSelection` at
      `packages/viewer/src/shell/use_label_measures.ts:129-149`, so that a
      host's layer misses a move of the canvas selection. And a dropped
      `marks` argument in the `frameHighlightMask` call of
      `packages/viewer/src/viewer/inspection_element_highlight.tsx:132`,
      which compiles because `clear` is optional.
    - Finding 103: a dropped `focus` in the dependencies of the presentation
      effect of `packages/viewer/src/shell/workspace_inspection.tsx`, and a
      `mark` without `generation` or `holder` in the memo of
      `useHighlightFocus` in `packages/viewer/src/shell/highlight_focus.ts`,
      both at commit `bc42e859b`.
    - The fix round of that review added a test that fails under each of
      these breaks, in `packages/viewer/tests`:
      - `workspace_layers_hover.test.tsx`: "a geometry event of the row's
        frame measures the row's outline again at the moved box", and "a
        host's pick hides the row's outline, and a host's instance highlight
        and Highlight components keep the outline on the row's element",
        for finding 104.
      - `highlight_mask_clear.test.tsx`: "a host's instance highlight follows
        a move of the canvas selection that renders apart from it, and keeps
        its marks clear of the scrim", and the same case for a host's element
        highlight, for finding 105.
      - For finding 103, the fix removed the hand-made `mark`: the keys of
        each shown frame's depth, from `highlightDepths` in
        `highlight_focus.ts`, now start the presentation.
        `workspace_focus_claim.test.tsx`: "a selection under another holder
        presents the frame again at the new depth, under the workspace's own
        claim", and `workspace_highlight_press.test.tsx` checks a Layers row
        press under the highlight, which fail when the effect drops its keys.
- **Problem:** A one-line break of a viewer rule can pass every viewer test,
  and only a reviewer who runs breaks by hand finds it. Two review rounds of
  one branch found the six gaps and the six more changes above.
- **Impact if no action:** A later change can break a rule of the viewer or
  of `@mokly/ui` that no test guards, and the gate stays green.
- **Root question:** How does the repository find a rule of the viewer or of
  `@mokly/ui` whose one-line break no test catches, before the change merges?
- **Options:**
  - **A.** Change nothing. Keep the rule of the `testing` skill and the hand
    runs of reviewers. Cost: a gap stays until a reviewer happens to run its
    break. Effort: Small.
  - **B.** Add a rule to the `testing` skill: a value that a container
    computes for a package component needs one test through the container,
    with the value from its real source. Cost: a shared skill change, and it
    acts only when agents follow it. It covers gaps 1 and 3, not the others.
    Effort: Small.
  - **E.** Add a rule to the `testing` skill, beside its rule for a guard with
    two or more conditions: when a rule must run before each of several early
    returns, give one test case for each early return. Cost: a shared skill
    change, and it acts only when agents follow it. It covers the case of the
    pick switch in **Previous examples**, which no standard mutant of C
    reaches. Effort: Small.
  - **C.** Add a report-only mutation run, such as StrykerJS, over the changed
    files of `packages/viewer/src` and `packages/ui/src`, as an npm script
    that a writer or a reviewer runs. It reports each surviving change and
    fails nothing. The tool needs a trial with the `tsx --test` runs of the
    package `test` scripts, for example through a command runner. Cost: a new
    dev dependency, run time, and the triage of each surviving change, some
    of which no test can catch. Effort: Medium.
  - **D.** Do C, and add the run to `cargo xtask check` as a suite that fails
    when a changed line has a surviving change, with an agreed way to mark a
    change that no test can catch. Cost: a new gate, its run time on every
    change, and the upkeep of the marks. Effort: Large.
- **Left out:**
  - A lint. No lint can tell whether a test catches the break of a rule.
  - A browser spec for each rule. The rules need no layout, so a unit test is
    the lowest level that fails, and a spec does not find a missing test.
- **Wider fix:** C. It finds each untested path that a standard mutant of
  its tool reaches. D is its gate form. It does not find every shape: the
  standard StrykerJS mutators change one operator, condition, or value, so a
  break that adds a condition, such as the pick switch of finding 602 in
  **Previous examples**, passes it. E covers that shape as a written rule. No
  structural fix removes the class, because the break is a changed value
  inside code that looks right.
- **Previous examples:**
  - The six gaps and the six more changes in **Background**.
  - On 2026-12-08, the finding checks of review round 2 of pull request #732
    ran one-line breaks of the element pick, element highlight, and element
    map read rules of `packages/viewer`, and all 968 viewer Node tests passed
    under each break. The branch then added a case for each rule.
  - On 2026-12-09 review round 5 of the element inspection branch,
    `calummoore/json-data-views-mm0d`, found two more gaps. The final call of
    each finding was to add its missing case in that branch.
    - Finding 602: `Picking.start` in `packages/viewer/src/viewer/picking.ts`
      ends a pick of the other target with `cancelled` at line 27, before it
      returns the activation of a pending pick at lines 29-30. A change of
      line 27 to `if (this.active && this.requested !== target)` passed every
      test, and `startPick()` during a pending element pick then returned the
      element pick's activation. By a reading of the StrykerJS mutators, no
      standard mutant of lines 27, 28, and 30 makes this change, so C cannot
      find it. E covers it.
    - Finding 701: `useWorkspaceSelection` in
      `packages/viewer/src/shell/workspace_selection_view.tsx` hides the phone
      pill outside Inspect with the condition `tab === "inspect"`. A change
      that dropped the condition passed every test. A report-only run of C
      reports the dropped condition as a surviving change.
- **Related:**
  - The deleted item `gate-test-release-order-proof.md`: the same kind of
    tool. Its option C proposed a mutation-testing gate, such as
    `cargo-mutants`, for the tests of a gate. Cal chose its option A on
    2026-12-04, a rule of the shared `testing` skill, so C here needs its own
    approval.
  - `plans/follow-ups/contract-violation-table-test.md`: the same kind of
    tool. Its option E adds a `cargo-mutants` suite for reader modules of
    `crates/mokly-model/src`. One approval can serve both.
    Neither item waits for the other.
  - `plans/follow-ups/element-state-readers-take-checked-map.md`: the same
    evidence. The raw reads of the ready element state, in place of the
    checked layers, are surviving changes that no product path can show. Neither item waits for the other.
  - `plans/follow-ups/escape-under-host-highlight-untested.md`: the same
    class. A claim kind added to the early return of Escape is a one-line
    break that no test catches today. Neither item waits for the other.
  - `plans/follow-ups/canvas-tab-rules-lack-a-class-test.md`: the same class,
    with a competing detection fix, a class test of the canvas tab rules.
    The break of `workspaceCanvasMode` in gap 4 is a tab rule that it would
    cover. Either answer can stand alone.
  - `plans/follow-ups/changes-click-on-gated-set-untested.md`: the same class
    in the viewer canvas: a change of the mode rule of Changes passes every
    test. C here would report it. Neither item waits for the other.
  - `plans/follow-ups/hover-target-cache-lists-its-inputs.md`: the same
    evidence. Two of the round 2 changes leave an input out of the key of the
    hover's target cache. Its option A removes that kind of break, and C here
    detects the class. Neither item waits for the other.
  - `plans/follow-ups/link-record-outlives-its-click.md`: the same case. Gap
    6 is the case of its **Previous examples**: a record kept after a click
    that selected nothing. Neither item waits for the other.
  - `plans/follow-ups/hover-reader-repeats-box-core.md`: the same code. The
    round 2 change of the `geometry` event is in `hear` of
    `canvas_hover_reader.ts`, which its options C and D move. Neither item
    waits for the other.
  - `plans/follow-ups/element-features-lack-usage-update-tests.md`: the same
    class: with its usage-update branches removed, every test passed. C here
    would report those gaps. Neither item waits for the other.
- **Recommendation:** C. It finds the class without a new gate, and its
  first reports show whether the noise allows the gate of D.
- **Action:** ask the user, because C adds a check that is a test for the
  class, which the user decides, and no recorded user decision covers it.
