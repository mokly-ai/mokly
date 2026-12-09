# Break checks miss a constant pass-through

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review rounds 1
  and 2, the wider fix of findings 603 and 604, split off.
- **Location:** `skills/testing/SKILL.md:68-88` of the shared
  `Firna-AI/skills` repository, the section "Prove that each test can fail",
  checked at commit `797e97b`. Its lines 72-74 list the breaks "revert the
  change, flip the condition, or return a default". None in this
  repository.
- **Reason:** The change lives in the shared skills repository, outside this
  repository, so its owner accepts it in a separate pull request.

- **Terms:**
  - **Break check:** a step of the `testing` skill. The author breaks the
    code on purpose, checks that the new test fails, and restores the code.
  - **Pass-through:** code that takes a value from its input and gives it
    on unchanged, such as an option that reaches a stylesheet, or a
    stylesheet rule that reads a custom property.
- **Background:** On 2026-12-04, `hostTabWidth` in
  `packages/viewer/src/shell/host_tab.tsx:62-73` began to pass
  `slots.hostTab.width` of `@mokly/viewer` to the layout. Every test of it
  used the width 440: two in `packages/viewer/tests/host_tab.test.tsx` and
  two in `tests/browser/viewer_host_tab.spec.ts`. The author's break checks
  tried each break on the skill's list, and none tried a constant.
- **Problem:** Two cases in the same branch.
  - At commit `12d0b4a4b`, every width test used 440: two Node tests in
    `packages/viewer/tests/host_tab.test.tsx` and two desktop cases in
    `tests/browser/viewer_host_tab.spec.ts`. A constant `440` in
    `hostTabWidth`, run with the code changed in memory, passed both Node
    tests, and the desktop cases used only 440, so they pass it too. Commit
    `8185c8fd5` added a second width, 400, to the Node test, which fails
    under that break.
  - At commit `8185c8fd5`, the two desktop cases still measured the rendered
    right panel at 440px only, so a stylesheet rule that capped the width,
    `min(var(--mbk-panel-width, 312px), 440px)`, passed them. The compact
    case passed 440px to a 390px viewer, so a sheet rule of
    `min(100%, var(--mbk-panel-width, 100%))` passed it too. The next commit
    set a second width, 500px, in each desktop case and used 320px in the
    compact case.
- **Impact if no action:** Other tests of a pass-through can use one value
  only, and their break checks still pass.
- **Root question:** How does an author find a pass-through test that one
  constant can satisfy?
- **Options:**
  - **A.** Add one break to the skill's list: for code that passes a value
    through, return the test's own literal as a constant, and clamp the
    value at that literal, such as `min(value, literal)` or
    `max(value, literal)`. The clamp keeps the cases that check a fallback
    green, so it finds a test whose other cases hide the constant. A test
    with one value then fails its own break check. Each author then tries
    one more break for each pass-through. Effort: Small.
  - **B.** Use a property test with generated values for each pass-through,
    as a test of a requirement of the change. No workspace package has
    `fast-check`, and `skills/testing/references/property-tests.md:3-5` says
    to propose a new library to the user, not to add it. It adds gate time.
    On 2026-12-01 the user declined a class test for a similar case, as
    `plans/follow-ups/comparison-error-order-one-schedule.md` records.
    Effort: Medium.
- **Left out:** A mutation-testing gate: common mutation tools do not
  replace a variable with a test's literal, and a gate needs the user.
  Fewer than three approaches are real, because the class is found either
  by the author's break list or by generated values.
- **Wider fix:** A. It reaches every pass-through test that an author
  writes.
- **Previous examples:** `plans/follow-ups/capture-batch-test-ignores-workers.md`,
  a test whose helper ignores the worker count, so one constant passes every
  case.
- **Related:**
  - `plans/follow-ups/capture-batch-test-ignores-workers.md`: the same
    class. Its **Wider fix** says that the rule "Prove that each test can
    fail" already covers it. This item shows that the rule's list misses
    the constant break, so option A also serves that item.
  - `plans/follow-ups/comparison-error-order-one-schedule.md`: the same
    kind of weak test, and the user's decision of 2026-12-01 against a class
    test, which bears on option B.
  - `plans/follow-ups/fake-store-rule-only-in-review.md`: the same file. It
    also edits `skills/testing/SKILL.md`, so one skills branch can carry
    both changes.
  - `plans/follow-ups/layout-order-class-tests.md`: a fix that removes a
    cost. Its option C adds `fast-check` to the npm workspace, which removes
    the library cost of option B here.
  - `plans/follow-ups/composed-workers-tested-through-copies.md`: the same file. It adds a rule to `skills/testing/SKILL.md` for tests that run a hand-built copy of a composed worker, so one skills branch can carry both changes.
- **Recommendation:** A. One line in the break list reaches every author at
  no run-time cost.
- **Action:** fix after merge, apply A, because the change lives in the
  shared skills repository.
