# Break checks miss a constant pass-through

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review round 1,
  the wider fix of finding 603, split off.
- **Location:** `skills/testing/SKILL.md:74-94` of the shared
  `Firna-AI/skills` repository, the list "Prove that each test can fail".
  Its lines 78-80 list the breaks "revert the change, flip the condition, or
  return a default". None in this repository.
- **Reason:** The change lives in the shared skills repository, outside this
  repository, so its owner accepts it in a separate pull request.

- **Terms:**
  - **Break check:** a step of the `testing` skill. The author breaks the
    code on purpose, checks that the new test fails, and restores the code.
  - **Pass-through:** code that takes a value from its input and gives it
    on unchanged, such as an option that reaches a stylesheet.
- **Background:** On 2026-12-04, `hostTabWidth` in
  `packages/viewer/src/shell/host_tab.tsx:62-73` began to pass
  `slots.hostTab.width` of `@mokly/viewer` to the layout. Every test of it
  used the width 440: two in `packages/viewer/tests/host_tab.test.tsx` and
  two in `tests/browser/viewer_host_tab.spec.ts`. The author's break checks
  tried each break on the skill's list, and none tried a constant.
- **Problem:** A change that returns the test's own literal, a constant
  `440` in `hostTabWidth`, passed all four width tests. A run with the code
  changed in memory showed the two Node width tests passing, and the two
  browser cases pass only 440. The direct fix added a second width, 400, to
  `packages/viewer/tests/host_tab.test.tsx`, which fails under that break.
- **Impact if no action:** Other tests of a pass-through can use one value
  only, and their break checks still pass.
- **Root question:** How does an author find a pass-through test that one
  constant can satisfy?
- **Options:**
  - **A.** Add one break to the skill's list: for code that passes a value
    through, return the test's own literal as a constant. A test with one
    value then fails its own break check. Effort: Small.
  - **B.** Use a property test with generated values for each pass-through.
    No workspace package has `fast-check`, and
    `skills/testing/references/property-tests.md:3-5` says to propose a new
    library to the user. A property test for the class also counts as a
    test for the class, which needs the user. It adds gate time. On
    2026-12-01 the user declined a class test for a similar case, as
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
- **Recommendation:** A. One line in the break list reaches every author at
  no run-time cost.
- **Action:** fix after merge, apply A, because the change lives in the
  shared skills repository.
