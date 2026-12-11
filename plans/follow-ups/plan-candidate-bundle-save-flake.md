# A plan candidate test misses its bundle save now and then

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope (unrelated flaky test).
- **Added:** 2026-12-11, from the complete gate of the branch `calummoore/resizer-right-panel-ab6b`, which changes no Rust code.
- **Location:** `mokly-render` integration test `plan_candidate_tests::an_unrelated_broken_link_rejects_the_plan_and_keeps_native_results`.
- **Reason:** The test is outside the branch's change.

- **Problem:** One gate run failed with "Mock for BundleStore::save was never called. Dead mocks should be removed." Three reruns of the test alone passed.
- **Suspected source:** the test's mock expects a save that a timing-dependent path makes, so the save can come after the test checks its mocks.
- **Impact if no action:** The gate fails now and then on an unrelated change.
- **Task:** Find the nondeterminism, give the test an explicit readiness signal or captured inputs, and record pass counts before and after.
