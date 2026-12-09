# Serve ignored-file test misses its rebuild

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/conductive-compare-views-in-parallel-3fub`, an unrelated flaky test of its local complete gate.
- **Location:** `crates/mokly-cli/tests/serve_js/html_dependency_tests.rs`, the test `serve_reports_each_ignored_file_once_per_attempt`, and `crates/mokly-cli/tests/serve_js/support.rs:154`, `wait_line`, which waits 30 s for a log line.
- **Reason:** The branch that saw the failure changes only the comparison engine of `crates/mokly-compare`, which Serve's watch path does not reach in this test.

- **Category:** Test.
- **Terms:**
  - **Manual rebuild:** the Serve log line that a watched rebuild prints when the test asks Serve to rebuild after an edit.
  - **Complete gate:** `cargo xtask check`, which runs every verification suite. Its Rust suite runs `cargo nextest run --locked -p "mokly-*" -p xtask`, with many test processes at once.
- **Background:** The test starts a Serve process over a fixture catalogue, edits files, and waits for log lines through `wait_line`. `wait_line` fails the test when the line does not arrive within 30 s. The test passed in two earlier complete-gate runs on the same machine and commit.
- **Problem:** On 2026-12-02 one complete-gate run failed this test after 30.214 s with the panic `missing manual rebuild; logs: [...]` at `crates/mokly-cli/tests/serve_js/support.rs:174`. A targeted rerun (`cargo nextest run -p mokly-cli -E 'test(serve_reports_each_ignored_file_once_per_attempt)'`) passed in 4.444 s. The machine had 4 vCPUs, swapped through the run, and ran the gate's parallel Rust tests at the same time. The first suspected source was the 30 s wait under load: the rebuild or its log line came late, not missing. On 2026-12-08 the test `serve_js::html_dependency_tests::serve_reports_each_ignored_file_once_per_attempt` also failed alone, with no load from other tests, in 1 of 3 runs, with `missing manual rebuild`. The record of that run gives no commit, command, or elapsed time. So load from other tests does not explain every failure, and the rebuild or its log line can also go missing.
- **Impact if no action:** A run can fail the gate on this test at random, also on an idle machine, and each failure costs a rerun of the complete gate.
- **Root question:** How does this test learn that the rebuild happened, without a wall-clock bound that load can pass?
- **Options:**
  - **A.** Reproduce first: run the test with `--stress-count`, alone and beside a CPU-heavy job, and record the pass count and the log of each failure. Then decide from the evidence. Effort: Small.
  - **B.** Wait for an explicit readiness signal of the rebuild that Serve already records (an event or a counter of the watched attempt), in place of a log line within 30 s. Effort: Medium.
  - **C.** Move the test to a serial test group in `.config/nextest.toml`, so that other test processes do not compete with it. Cost: the failure of 2026-12-08 ran with no other tests, so C alone does not fix it. Effort: Small.
- **Left out:** A longer wait or a retry, because the testing rules forbid each and they hide the source.
- **Wider fix:** B, an explicit readiness signal, for every `wait_line` caller.
- **Previous examples:**
  - Pull request #296 recorded another test that failed once in a local complete gate and passed on a rerun (`environment_probe_runs_with_a_token_and_absolute_manager_path`). Its item is no longer in the repository.
  - The Serve test `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry` in `crates/mokly-cli/tests/serve_js/watch_tests.rs` failed six times from 2026-11-27 to 2026-12-06, in the macOS native job of CI and in local gates on Linux. It used the same helper file. Its wait `Serve::ready` took the first new revision whose document held `</h1>`, and an extra rebuild after the start of Serve gave such a revision with the old text. On 2026-12-07 its wait became the document text `>After</h1>` of the rebuild that the test asks for, an explicit readiness signal.
- **Related:** `plans/follow-ups/serve-extra-rebuild-after-start.md`: a weak link, the same helper file `crates/mokly-cli/tests/serve_js/support.rs`. Its option B changes the fixture of every Serve test, this test included. This test has no package roots, and nobody checked whether it gets that extra rebuild.
- **Recommendation:** A, then B. The evidence decides whether the line is late or missing.
- **Action:** fix after merge, apply A, because the branch that saw it does not touch the Serve watch path, and a fix needs a reproduction first.
