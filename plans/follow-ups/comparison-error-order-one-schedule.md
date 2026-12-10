# Comparison error-order test checks one completion order

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 2.
- **Location:** `crates/mokly-compare/src/_tests_/scheduling/order_tests.rs:23`,
  `crates/mokly-compare/src/_tests_/scheduling/control.rs:74`.
- **Reason:** The test is in `mokly-compare`, which the branch that found it
  does not change.

- **Terms:**
  - Comparison: the step that compares the base and head views of a build with
    Changes, in `crates/mokly-compare`.
  - Completion order: the order in which the workers finish their jobs.
- **Background:** The comparison prepares views on workers and consumes them in
  pairing and view order (`collect` at
  `crates/mokly-compare/src/comparison_views.rs:119-120`, and `stream` at
  `crates/mokly-compare/src/comparison_routes.rs:17`). When two views fail, it
  must return the error of the earlier view. The test
  `later_preparation_failure_finishes_first_but_the_earlier_view_keeps_error_priority`
  sets `later_first: true`. Only that value forces an order: the later failure
  finishes first (`control.rs:74-77`,
  `crates/mokly-compare/src/_tests_/scheduling/window_control.rs:110-114`).
  With `false`, the threads finish in any order.
- **Problem:** With only the later-first order, a change where the last failure
  to finish wins still returns the earlier view's error and passes the test. A
  search found no other comparison test with two failures.
- **Impact if no action:** A regression could make two runs of the same build
  report different failing views.
- **Root question:** How do we prove that the comparison reports the earliest
  failed view in every completion order?
- **Options:**
  - **A.** Add an earlier-first switch to the test control, which makes view 0
    finish before view 1, and run the test under both switches. Assert the
    same error path in both. The event-order checks at
    `order_tests.rs:46-67` hold only for the later-first order, so put each
    order in its own test function instead of a branch on the switch. Cost: one control field and its two wait points.
    Effort: Small.
  - **B.** Keep the test and add an assertion that names the order. Cost: it
    still runs one order. Effort: Small.
- **Left out:** A property test, because two failing views have only two
  orders, and A runs both.
- **Wider fix:** None for this test alone. The `testing` skill rule "Prove that
  each test can fail" covers tests that cannot fail under the change they
  name. On 2026-12-01 the user declined a class test for the static output
  and kept single-property tests.
- **Previous examples:** Review finding 2 of 2026-12-01 on branch
  `calummoore/cpu-performance-issue-59gf`, the same gap in the static assembly
  test, fixed in commit `d2155653a` (#639), which squashed that branch.
- **Related:**
  - `plans/follow-ups/rust-test-assertions-in-branches.md`: it removes assertions inside branches on a case, so option A must not add one.
  - `plans/follow-ups/capture-batch-test-ignores-workers.md`: the same class, `mokly-compare` test cases that name more schedules than they run.
  - `plans/follow-ups/break-checks-miss-constant-pass-through.md`: the same kind of weak test. Its option B, a class test, meets this item's decision of 2026-12-01 against one.
- **Recommendation:** A. Two failing views have two orders, and A runs both.
- **Action:** fix after merge, apply A, because the test is outside the files
  of the branch that found it.
