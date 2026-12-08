# One-line viewer breaks pass every test

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1:
  option F of the check of finding 4, the shared detection fix of findings
  2, 3, 4, 102, 103, and 104 of that round. Options C and D here are its
  report-only and gate forms, and option B here is option E of that check.
- **Location:** `packages/viewer/src` and `packages/ui/src`, the code that a
  mutation run would change. `package.json`, the dev dependencies and the
  scripts that a check would add. `scripts/verification/node-execution.mjs`,
  which builds the `tsx --test` command of `npm test`, and the `test` scripts
  of `packages/viewer/package.json` and `packages/ui/package.json`, which run
  `tsx --test tests/*.test.ts tests/*.test.tsx`. `xtask/`, the suites of
  `cargo xtask check`, for option D. The `testing` skill of the shared skills
  repository `Firna-AI/skills`, for option B.
- **Reason:** Each option but A waits for the user: B changes a shared skill,
  C adds a check that is a test for the class, which the user decides, and D
  also adds a gate.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Mutation run:** a tool run that changes one small piece of the code at
    a time, such as a condition or a value, runs the tests, and reports each
    change that no test fails on.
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
       the element took the title of the routed entry in place of the
       variant of its own frame; the element's `id` never reached the
       section; or each source kind but one became a fixed value.
    2. The placement and the gating of the hover outline, in the first copy:
       the outline took its box before the cut to its frame; it drew before
       the selection, so the selection's name tag covered its own; the
       workspace told it that the layout is always wide; or the workspace
       ignored the rule that a removed entry draws no hover.
    3. The element-details line of Selection, in the first copy: the line
       never gave "unavailable".
    4. Six rules of the hover reader, in the second copy: it measured again
       at each `hover` event of one target; it took the event's boxes of a
       key with one copy after a usage revision; it measured through the
       request path of a host pick; it read the raw ready element state in
       place of the checked map; a removed entry took the canvas mode of its
       tab (`workspaceCanvasMode` in
       `packages/viewer/src/shell/canvas_modes.ts:26-31`, which no test
       calls); or it was told that the layout is always wide.
    5. The claim rule of the click and the hover, in the second copy:
       `|| claim === "highlight"` in the components-only test of both made a
       host's instance highlight select components only.
    6. The link record and the checked map, in the second copy: the click
       listener kept the record of an earlier click after a click that
       selected nothing, so a link's navigation took back the earlier
       click's selection; or the click, Escape, the element box, or the
       selected element read the raw ready element state, in four runs.
  - In each case the viewer suite gave the same result as with no change.
  - The fix round of that review added a test for each change whose break a
    reader or a host can see. The changes with no visible effect, such as the
    removed-entry rule and the checked-map reads, still pass every test.
  - The `testing` skill already asks each new test to fail under the break
    that it guards. The reviewers found these gaps only because they ran the
    breaks by hand.
- **Problem:** A one-line break of a viewer rule can pass every viewer test,
  and only a reviewer who runs breaks by hand finds it. One review found the
  six gaps above in one branch.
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
- **Wider fix:** C. It finds the class, whatever shape the next untested path
  takes. D is its gate form. No structural fix removes the class, because the
  break is a changed value inside code that looks right.
- **Previous examples:**
  - The six gaps in **Background**.
  - On 2026-12-08, the finding checks of review round 2 of pull request #732
    ran one-line breaks of the element pick, element highlight, and element
    map read rules of `packages/viewer`, and all 968 viewer Node tests passed
    under each break. `plans/follow-ups/gate-test-release-order-proof.md`
    records them.
- **Related:**
  - `plans/follow-ups/gate-test-release-order-proof.md`: the same kind of
    tool. Its option C proposes a mutation-testing gate, such as
    `cargo-mutants`, for the tests of a gate, so one approval can serve both.
    Neither item waits for the other.
  - `plans/follow-ups/contract-violation-table-test.md`: the same kind of
    tool. Its option E adds a `cargo-mutants` suite for the map reader
    modules of `crates/mokly-model/src`. One approval can serve both.
    Neither item waits for the other.
  - `plans/follow-ups/element-state-readers-take-checked-map.md`: the same
    evidence. The raw reads of the checked map are surviving changes that no
    product path can show. Neither item waits for the other.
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
  - `plans/follow-ups/element-features-lack-usage-update-tests.md`: the same
    class: with its usage-update branches removed, every test passed. C here
    would report those gaps. Neither item waits for the other.
- **Recommendation:** C. It finds the class without a new gate, and its
  first reports show whether the noise allows the gate of D.
- **Action:** ask the user, because C adds a check that is a test for the
  class, which the user decides, and no recorded user decision covers it.
