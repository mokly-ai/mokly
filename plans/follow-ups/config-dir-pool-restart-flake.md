# A config dir pool restart test misses its hit now and then

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope (unrelated flaky test).
- **Added:** 2026-12-11, from the complete gate of the branch `calummoore/resizer-right-panel-ab6b`, which changes no Rust code.
- **Location:** `crates/mokly-compare/tests/config_dir_pool_tests.rs:54`, the test `restarted_disk_recipes_reject_an_added_earlier_config_dir_paths_target`.
- **Reason:** The test is outside the branch's change.

- **Problem:** One gate run failed at line 54 with `left: Some(NoRecord)` and `right: Some(Hit)`. Three reruns of the test alone passed. The previous gate run on the same Rust code passed it.
- **Suspected source:** the restarted pool reads its disk record before a write of the earlier run is visible, possibly under the load of the full parallel suite.
- **Impact if no action:** The gate fails now and then on an unrelated change.
- **Task:** Find the nondeterminism, wait on an explicit signal that the record is written, and record pass counts before and after.
