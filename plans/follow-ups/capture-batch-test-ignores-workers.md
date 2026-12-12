# Capture batch test ignores its worker count

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its round 2 review.
- **Location:** `crates/mokly-compare/src/_tests_/capture_batch_tests.rs:16`.
- **Reason:** The test is in `mokly-compare`, which the branch that found it
  does not change.

- **Terms:**
  - Capture: the bounded store of one side's rendered views, built by
    `capture_with_bound` in `crates/mokly-compare`.
- **Background:** The helper `captured(count, _parallelism, bound)` takes a
  worker count but ignores it: the underscore name shows that no code reads
  it. `capture_with_bound` reads through `collect_comparison`
  (`crates/mokly-compare/src/comparison_capture.rs:109`), and the test fake
  `capture_producer::produce` answers it in one sequential loop. Commit
  `77021d88c` (#452) replaced the batched fake, which read
  `comparison_parallelism`, with that sequential one, and the parameter lost
  its use. Its callers pass different counts, so cases that look like a
  one-worker and a three-worker run use the same schedule.
- **Problem:** The test does not exercise the worker counts that its callers
  name, so a defect that shows only with several workers passes.
- **Impact if no action:** A reader trusts coverage that does not exist.
- **Root question:** How do the capture batch tests run the worker counts that
  they name?
- **Options:**
  - **A.** Give the test a fake producer that runs a window of the given
    worker count, as the batched fake before `77021d88c` did, and pass the
    count to it. Cost: a second fake beside the sequential one. Effort:
    Small.
  - **B.** Remove the parameter and the duplicate cases, and name the one
    schedule that runs. Cost: the test then covers no window. Effort: Small.
- **Left out:** A lint for unused test parameters, because the underscore
  already silences it on purpose.
- **Wider fix:** None. The `testing` skill rule "Prove that each test can fail"
  covers a case that cannot fail.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/comparison-error-order-one-schedule.md`: the same class of problem in the `mokly-compare` tests.
  - `plans/follow-ups/break-checks-miss-constant-pass-through.md`: the same class. It adds the constant break to the `testing` skill's list, which would have caught this test.
- **Recommendation:** A. It keeps the cases and makes them test what they name.
- **Action:** fix after merge, apply A, because the test is outside the files
  of the branch that found it.
