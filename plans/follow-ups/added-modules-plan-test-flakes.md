# Added-modules plan candidate test flakes

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from pull request #839, branch `calummoore/determining-mock-path-mfid`, during its local repository suite after its rebase onto `main` at `e7888fb0b`.
- **Location:** `crates/mokly-render/tests/integration/plan_candidate_tests.rs:121-145`, `added_modules_keep_current_plans_but_stale_candidates_reject_them`, the assertion `assert_eq!(fixture.sent_plan(), !stale, "stale={stale}")` at line 136.
- **Reason:** The pull request that found it changes no file under `crates/mokly-render`, and the test passed in five reruns, so the fix belongs to its own branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Plan candidate:** a render plan that the sidecar may reuse for a later render, unless an added module makes it stale.
- **Background:**
  - The test runs twice, with `stale` false and then true. Each pass writes `added.ts` and another module into a fixture. With `stale` true, it also writes `value.tsx`, which makes the earlier plan stale. It then checks whether the renderer sent the earlier plan: `fixture.sent_plan()` must equal `!stale`.
  - In `cargo xtask check --suite repository` on a Linux cloud computer, the test failed once with:

    ```text
    FAIL [1.329s] mokly-render::integration_tests integration::plan_candidate_tests::added_modules_keep_current_plans_but_stale_candidates_reject_them
    assertion `left == right` failed: stale=false
    ```

  - In the pass with `stale` false, the renderer did not send the current plan, so it treated a plan that should stay current as stale.
  - The test then passed in 5 of 5 reruns alone, at 2.3 to 2.7 seconds each. The full `cargo nextest run --locked -p "mokly-*" -p xtask --no-fail-fast` then passed 4045 of 4045 tests. The computer had little free disk and had run heavy builds just before.
  - `plans/follow-ups/ancestor-churn-disables-durable-capture.md` names the same test file for another reason.
- **Problem:** The test sometimes sees no sent plan in its `stale=false` pass. Either the fixture writes reach the watcher in a different order, or the plan check reads file state before the writes settle.
- **Impact if no action:** The repository suite fails now and then on code that the change under test does not touch.
- **Root question:** What makes the renderer reject a current plan in the `stale=false` pass, and how does the test wait for the state that it asserts?
- **Options:**
  - **A.** Reproduce with a repeat run under load, record the pass count, and find which event order gives no sent plan. Then make the test wait for an explicit readiness signal of the fixture before it renders, as the `deterministic-tests` skill says. Effort: Medium.
  - **B.** If the reproduction shows that the renderer marks a plan stale from a timestamp or a partial write, fix the staleness check in `mokly-render` to compare content, with a unit test. Effort: Medium.
- **Left out:** A retry or a longer wait, because a test fix must not retry or raise a time limit.
- **Wider fix:** None found. The cause is not known yet.
- **Previous examples:** None found for this test.
- **Recommendation:** A, then B if the reproduction shows a renderer defect.
- **Action:** fix after merge, apply A, because the failure is in code that this pull request does not change.
