# The design catalogue test file is at its cap

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 1:
  a problem that the review listed outside its scope. Updated on 2026-12-09 from the branch `calummoore/json-data-views-mm0d`: the line count and the test ranges after the fix of finding 901 of its review round 5.
- **Location:**
  - `tests/design_catalogue.test.ts`, 297 lines.
  - `scripts/verification/ratchets/length-policy.mjs:7`, `SOURCE_LIMIT`, and
    `:105-108`, `lengthFinding`, which fails a changed file with more than
    300 lines.
  - `tests/helpers/file_fixture.ts:15`, `fileFixture`, and
    `tests/helpers/served_design.ts:86`, `serveExample`, which give the file
    its one Serve of the example.
  - `scripts/verification/node-execution.mjs:20-23`, where the viewer runner
    starts `node --test` over the test files, with the arguments that lines
    10-19 build.
- **Reason:** No branch needs room in the file yet, and the review that
  found the problem covered only the Layers mark check.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Design check:** a helper under `tests/helpers/` that reads the served
    design views and returns a list of violations, such as
    `keyboardStopViolations` in `tests/helpers/design_rules.ts`.
  - **Serve:** one `mokly serve` process of the example catalogue under
    `examples/basic`. It renders every view of the example before the tests
    read it.
- **Background:**
  - `tests/design_catalogue.test.ts` runs the design checks of the example.
    `fileFixture` starts one Serve for the whole file on first use, and each
    served test awaits it.
  - The file has 297 lines. The repository gate fails a changed TypeScript or
    JavaScript file with more than 300 lines, through
    `node scripts/verification/source-file-length.mjs` in the repository
    suite of `cargo xtask check`. No reviewed exception exists for a test
    file.
  - On 2026-12-07 the branch that added `layersMarkViolations` ran it from an
    existing test, with one import line, one call, and one comment. That
    took the file from 296 to 299 lines.
  - Fifteen tests of the file have the short form: a name, the shared setup,
    and an `assert.deepEqual` of the violations of a design check against
    `[]`. They are at lines 58-80 and 213-297. Fourteen hold one such
    assertion. The test at lines 241-249, "each artboard draws Highlight
    components in the shell's state", holds two. Three tests
    hold long bodies with inline assertions: "nested and caller-owned
    instances keep their owner chains" at lines 82-141, "the Layers tree
    counts its components and lists component rows alone without element
    details" at lines 143-174, and "a selection opens and marks its own row
    in the Layers tree, whatever its kind" at lines 176-211.
  - The Node test runner runs each test file in its own process. So a new
    test file that reads the served example starts a second Serve. On
    2026-12-08 the first served test of the file took about 25 seconds on
    the machine of the branch that found the problem.
  - A test name can be selected with
    `npm test -- tests/design_catalogue.test.ts --test-name-pattern={regex}`.
- **Problem:** Three more lines in `tests/design_catalogue.test.ts` pass
  the file-length gate, and a fourth fails it. An import line and a call
  line inside an existing test still fit, but a new `test(...)` block with
  its own name, its setup, and its assertion needs more than three lines, so
  the next design test that a branch adds there fails the gate.
- **Impact if no action:** The next branch that adds a design test with its
  own name meets a gate failure and must make room first, under time
  pressure. It may then pack the check into an unrelated test or start a
  second Serve.
- **Root question:** Where does the next design check of the served example
  run, so that the file-length gate passes and the example serves once?
- **Options:**
  - **A.** Change nothing. Add each new check inside an existing helper or
    test, as the Layers mark check did. With three lines left, a new check fits
    only inside an existing test, with at most an import line, a call, and
    a comment. Cost: test names stop saying what they check, and the first
    check that needs its own test still meets the gate. Effort: Small.
  - **B.** Move the bodies of the three long tests into helpers under
    `tests/helpers/`, with no change of behaviour. Each test keeps its name,
    and each assertion moves unchanged. This frees about 110 lines. Cost:
    the file grows again by about six lines for each new test. Effort:
    Small.
  - **C.** Split the file into two test files, each with its own Serve, for
    example by contract. Cost: each viewer run starts a second Serve of the
    whole example, about 25 seconds of work on a developer machine, and
    every later split adds another. Effort: Small.
  - **D.** Keep one table of the short-form tests in a helper, such as
    `tests/helpers/design_served_checks.ts`. Each row holds a test name and
    its design checks. The test file loops over the table and declares one
    test for each row, with the same name, the shared setup, and the same
    `assert.deepEqual` against `[]` for each check of the row. The fifteen short-form tests and their
    imports leave the file, so it frees about 100 lines. A new design check
    then adds one row to the table and no line to the test file. The failure
    output names the test, as today. Cost: the test names move out of the
    test file. Effort: Small.
  - **E.** Share one Serve between several test files. The viewer runner
    starts one Serve before it starts `node --test`, passes its address to
    the test processes, and stops it after them. Cost: a change of the
    viewer runner, of `serveExample`, and of the Serve lifecycle, and a
    selected run of one test file still needs its own Serve. Effort: Large.
- **Left out:**
  - A reviewed cap exception for the test file. It weakens the gate, which
    needs the user, and B and D meet the goal.
  - Compact code, such as fewer blank lines or longer lines, to stay under
    the cap. The repository rules forbid it.
  - The `--test-global-setup` option of the Node test runner, for one Serve
    for every test file. The `engines` field of `package.json` allows Node
    22.15 and later Node 22 versions, and Node 22.23.2 rejects the option
    with "bad option".
  - Merge several short-form tests into one test. It changes the test names
    and reports several rules as one failure, and D gives the same room
    with each name kept.
- **Wider fix:** D. It is a structural fix: a new design check adds a row to
  the table, so the test file stops growing with each check. B frees room
  only once.
- **Previous examples:**
  - `plans/follow-ups/design-stop-check-skips-focusable-anchors.md` places
    its regression case in `tests/design_link_rule.test.ts`, which builds
    its catalogue from a parsed snippet. Since 2026-12-07 its Background
    also names the 299 lines of this file.
  - The Layers mark check of 2026-12-07 went into an existing test, not a
    test of its own.
- **Related:**
  - `plans/follow-ups/ui-state-mockup-coverage.md`: room in the same file.
    Its option B adds a design check over the served example. Under D here,
    that check adds a row to the table, and no test file line.
  - `plans/follow-ups/design-views-draw-unregistered-links.md`: room in the
    same file. Its options C and D add a design check of each served view.
    Under D here, the new check adds a row to the table.
  - `plans/follow-ups/design-stop-check-skips-focusable-anchors.md`: the same
    test file. Its option B changes an existing check, and its regression
    case goes in `tests/design_link_rule.test.ts`, so it needs no room here.
    The two items do not conflict.
  - `plans/follow-ups/canvas-narrow-desktop-dock-links.md`: room in the
    same file. Its option F adds a design check of the dock controls and the
    selection pill of each desktop view. Under D here, that check adds a row
    to the table.
  - `plans/follow-ups/props-edit-attempt-records.md`: room in the same file.
    Its option D adds a design check of each Props alert action that opens
    another design entry. Under D here, that check adds a row to the table.
  - `plans/follow-ups/props-first-retry-values-unchecked.md`: room in the
    same file. Its option D is the same check as option D of
    `plans/follow-ups/props-edit-attempt-records.md`. Its recommended A adds
    a row to an existing table of view facts and needs no room.
  - `plans/follow-ups/canvas-tab-links-pair-by-hand.md`: room in the same
    file. Its option A adds a test that the tab link of each Browse or
    Inspect artboard opens an artboard whose tab link returns. Under D here,
    such a check over the served example adds a row to the table.
  - `plans/follow-ups/inspect-body-owns-selection-section.md`: the same test
    file. Its **Left out** gives the cap of this file as one reason against a
    diagnostic line for each skipped Inspect copy. Room from D here does not
    bring that line back, because nobody reads the diagnostics of a passing
    run.
- **Recommendation:** D. It gives room for every later design check, keeps
  each test name and assertion, and keeps one Serve, so it needs no decision
  from the user.
- **Action:** fix after merge, apply D, because no branch needs room in the
  file yet, and the review that found the problem covered only the Layers
  mark check.
