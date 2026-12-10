# Fake browser child check of an MCP test flakes

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the branch `calummoore/agents-panel-m33-mcp-build-errors` (the build errors tool of Milestone 33), whose implementor saw the failure once in a full run of the `mokly-mcp` tests. That branch does not change the test.
- **Location:** `crates/mokly-mcp/tests/boundaries/browser_tests.rs:14-26`, the test `a_browser_that_stops_early_gives_its_last_error_line_and_leaves_nothing`. `crates/mokly-mcp/tests/boundaries/started.rs:52-71` (`expect_gone`) and `:74-83` (`gone`, the Linux check). `crates/mokly-mcp/tests/boundaries/fake_browser.rs:56`, where the fake browser starts its child `sleep 1000 ... &`.
- **Reason:** The test came to the primary branch with pull request #803, and the branch that saw the failure does not touch it, so one fix in its own pull request reaches every open branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Fake browser:** the shell script of the `mokly-mcp` boundary tests that stands in for Chromium. It records its process, its profile folder and the process ID of a child that it starts, and then takes the ending of its case.
  - **`expect_gone`:** the check that the browser and its profile folder are gone, and that its child is gone within 10 seconds, polled every 10 ms.
- **Background:**
  - `a_browser_that_stops_early_gives_its_last_error_line_and_leaves_nothing` starts a fake browser that writes an error line and exits before it answers. The capture then ends the browser's process group and deletes its profile folder.
  - `gone` on Linux treats a process as gone when `/proc/{pid}/stat` cannot be read or names the state `Z`.
  - On 2026-12-10, one full run of `cargo nextest run -p mokly-mcp` failed it after 0.021 s with "the child 104746 of the browser runs", at `crates/mokly-mcp/tests/boundaries/started.rs:66:9`. Three later full runs and a stress run passed.
- **Problem:** The check failed long before its 10-second deadline, so the polling loop ended because `gone` was true, and the assertion right after it then read `gone` as false. A read of `/proc/{pid}/stat` that fails for a moment while the killed child exits, and then succeeds, would cause that. Nobody has reproduced it, so the source is a suspicion.
- **Impact if no action:** The test fails now and then in the gate without a code change, and a rerun hides a real leftover child.
- **Root question:** How does the test decide once, and without a race, whether the child of the browser has ended?
- **Options:**
  - **A.** Assert on the value that ended the loop: keep the result of the last `gone` call and assert it, so that the two reads cannot disagree. Cost: a transient failed read still counts as gone, so a live child can pass the check. Effort: Small.
  - **B.** Treat only "no such process" as gone: check the error kind of the `/proc` read (`NotFound`), and treat any other read error as not gone, then keep A. Cost: none beyond the change; the check then names a real exit only. Effort: Small.
  - **C.** Wait for the child with a process-ID file descriptor (`pidfd_open` on Linux), which reports the exit once, in place of polling `/proc`. Cost: `unsafe` or a new crate in the test, and macOS needs another path. Effort: Medium.
- **Left out:** A longer deadline or a retry, because the failure came long before the deadline and the `testing` skill refuses a retry.
- **Wider fix:** B. One check that cannot read a transient error as an exit removes the race for each test that uses `expect_gone`.
- **Previous examples:** `plans/follow-ups/flaky-serve-binary-kill-exit-race.md` records another exit check that races with a killed process.
- **Recommendation:** B. It makes the loop and the assertion agree, and it counts only a real exit as gone.
- **Action:** fix after merge, apply B, because the test is flaky and the fix keeps every assertion; the flaky-test rule asks for a reproduction with pass counts before and after the fix.
