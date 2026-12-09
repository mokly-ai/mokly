# Plain group test times out on macOS

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch `calummoore/conductive-compare-views-in-parallel-3fub`, pull request #654, an unrelated flaky test of its CI.
- **Location:** The test `plain_groups_keep_the_session_and_signal_members_after_reaping` is at `crates/mokly-platform/tests/plain_group_tests.rs`, with its cleanup at line 18 to line 24 and its waits at line 67 to line 70 and line 82 to line 86. The stop is at `crates/mokly-platform/src/unix_process_tree/group.rs:44` to line 89 and line 98 to line 120, `crates/mokly-platform/src/unix.rs:154` to line 179, `crates/mokly-platform/src/unix_process_tree/outcome.rs:38` to line 63, `crates/mokly-platform/src/unix_group_members.rs:49` to line 92, `crates/mokly-platform/src/unix_group_members/system.rs:34` to line 47, and `crates/mokly-platform/src/unix_process_table/macos.rs:48` to line 59.
- **Reason:** Each fix needs the state of the group member at a timeout, and only the next failure or a repeat run on macOS can give it.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Guard:** the `ProcessGroup` of `mokly-platform` that owns the process group of one child, which is `UnixGroup` in `group.rs` on Unix.
  - **Stop:** `terminate` of the guard, which sends `SIGSTOP`, then `SIGTERM`, then `SIGCONT` to the process group.
  - **Group member:** the background shell `sh -c 'printf "ready\n"; exec sleep 60'`, which the root shell of the test starts in the root's process group.
- **Background:**
  - The test runs two rounds in one process. The first round starts the root with `configure`, which starts a new session. The second round uses `configure_plain`, which keeps the parent's session.
  - In each round, the root shell starts the group member in the background, reads one line from its stdin, and exits with code 23. The group member shares the root's stdout pipe.
  - A reader thread reads the root's stdout. It sends the first line, and then the rest of the output when the pipe closes.
  - The test waits up to 10 s for `ready`. Then it writes `exit` to the root, reaps the root with `Child::wait`, and calls `terminate`.
  - At line 84, the test waits up to 10 s for the end of the output. The pipe closes only when the group member exits.
  - The test reaps the root before the stop on purpose, as the comment at line 44 and line 45 says. `crates/mokly-platform/README.md` states the rule that this checks: a stop of a reaped child with no kept descendants signals only the group.
  - Product callers never stop a tree after its reap. They hold a `ProcessTree`, which reaps the root only after the guard drops, at `crates/mokly-platform/src/processes/tree.rs:17` to line 22. Only tests and mocks can take the child out, with `into_parts` at line 58. With `crates/mokly-test-support/src/reap_order.rs`, a test can check that no signal of a caller follows the reap.
  - After the reap, no process has the root's process ID. The group member keeps that ID reserved as its group ID. So `signal_group` in `group.rs` signals the group by its number, and the stop walks no descendant.
  - `SystemGroupSignal::signal` at `unix.rs:158` to line 168 sends each group signal with `kill(-pgid, signal)`. On macOS, line 174 passes each failure to `classify` in `unix_group_members.rs`.
  - The group member prints `ready` before its `exec` of `sleep`. So the stop can come while that `exec` runs.
  - The candidate sources, none of them confirmed:
    - The group signal gives ESRCH. `classify` then reports a gone group, and the guard sends nothing more.
    - The group signal gives EPERM, and the member read in `system.rs` finds no live member. A member with `PROC_FLAG_INEXIT` counts as exiting and gets no signal.
    - The identity of a member, its process ID and start time, changes after the member read. `SystemTable::signal` in `macos.rs` then sends nothing.
    - In each of these three cases, the guard reports no error, so `terminate` returns `Ok(())`.
    - The group signal succeeds, but the member does not act on it during its `exec`. This case is a guess, and nobody checked it on macOS.
  - A missed `SIGTERM` leaves `sleep 60` running for longer than the wait. A missed `SIGCONT` after a delivered `SIGSTOP` can leave the group member stopped, with `SIGTERM` pending.
  - The `Native (macos-26, shard 4/5)` job of CI run 46850044333, attempt 1, printed this after 10.069 s:

    ```text
    FAIL [  10.069s] (470/498) mokly-platform::plain_group_tests plain_groups_keep_the_session_and_signal_members_after_reaping
    thread 'plain_groups_keep_the_session_and_signal_members_after_reaping' (52496) panicked at crates/mokly-platform/tests/plain_group_tests.rs:84:60:
    called `Result::unwrap()` on an `Err` value: Timeout
    ```

  - The panic does not name the round. A normal run of both rounds takes about 0.05 s, so either round can hold the 10 s.
  - During the wait, 48 other tests of the same job passed. The longest time between two of these results was 2.94 s. So the runner did not stall.
  - The `macos-26` runner has 3 cores, as `plans/follow-ups/native-ci-timeout-headroom.md:16` records.
  - The rerun of the job, attempt 2 at the same commit `22aeadc77`, passed the test in 0.053 s. The previous commit of the pull request, `5186353cb`, passed it in 0.094 s, in CI run 46844738322.
  - The pull request changed only `crates/mokly-compare` and follow-up items. The test runs no code of that crate.
  - The failed macOS jobs of the last 400 CI runs, from 2026-11-25 to 2026-12-02, show no other failure of this test.
- **Problem:** The test failed once in CI, in the wait at line 84, with ``called `Result::unwrap()` on an `Err` value: Timeout``. So the group member kept the pipe open for 10 s after a stop that returned `Ok(())`. The suspected source is a stop signal that misses the group member during its `exec` of `sleep`, but no run has confirmed it.
- **Impact if no action:** A macOS job of the required CI can fail at random on this test, and each failure costs a rerun. Product callers stop a tree before its reap, but their members also run `exec`. So a product stop may share the source, and nobody checked this.
- **Root question:** How does this test prove on every run that a stop after the root's reap ends each member of the group?
- **Shared assumptions:**
  - The test keeps its real processes and its real signals. Source: the test, which checks the system guard end to end on Unix.
  - The test stops the group after the root's reap. Source: the comment at line 44 and the rule of `crates/mokly-platform/README.md` for a reaped child.
- **Options:**
  - **A.** Add a failure message only. When a wait times out, print the round and the lines of `ps -A -o pid=,ppid=,pgid=,stat=,command=` for the group, before the cleanup of the test kills the group. The `stat` letters show a stopped (`T`), sleeping (`S`), or exiting (`E`) member. Keep each assertion and each wait. Cost: the evidence waits for the next failure in CI, and the last 400 CI runs had one. Effort: Small.
  - **B.** Raise the limit of the second wait to less than 60 s, for example 30 s. It helps only when a slow `exec` delays the exit, because a missed `SIGTERM` or `SIGCONT` still fails the test. Cost: the testing rules allow a longer time limit only with the user's approval. Effort: Small.
  - **C.** Give the test `threads-required` in an override of `.config/nextest.toml`, so that fewer other tests run beside it. It helps only when the load is the source. Cost: the testing rules need the user's approval for a runner change whose only aim is a passing test. Effort: Small.
  - **D.** Remove the `exec` window from the test. Let the group member print its process ID with `ready`. Before the test writes `exit`, it polls `ps -o comm= -p` with that ID until it shows `sleep`, with a deadline of at least 10 s. `ps` works on Linux and macOS, and the crate keeps its process table private. Cost: the test no longer covers a stop during the `exec`, so D hides a defect of the guard there. Effort: Small.
  - **E.** Reproduce the failure first:
    - Add the failure message of A.
    - Add a temporary CI job on the `macos-26` runner, where the failure happened.
    - In it, run `cargo nextest run -p mokly-platform --test plain_group_tests` about 2,000 times. At the CI rate of one failure in about 400 runs, this gives about five failures.
    - Then repeat 20 times the nextest command that `cargo xtask check --suite native --shard 4/5` prints. This adds the load of the shard.
    - Record the count of passed runs and each printed state. Then ask the user to choose A, B, C, D, or F from the state.

    Cost: CI time and a temporary job. Effort: Medium.

  - **F.** Fix the stop in the guard for the case that the evidence names. Add a failing unit test on a mocked process table first. Git commands at `crates/mokly-git/src/system.rs:69` to line 80, render sidecars at `crates/mokly-sidecar/src/process_factory.rs:136` and line 132, and base installs at `crates/mokly-compare/src/process.rs:63` and line 73 attach the same guard. So the fix reaches them too. Cost: without evidence, a fix of the wrong case leaves the failure. Effort: Medium.
- **Left out:**
  - Change nothing. It fails the goal, because each failure fails a required CI job.
  - A retry. It lets a real failure pass, so it fails the goal.
  - A wait with no time limit. `sleep 60` ends after 60 s, so the test then passes and hides a missed `SIGTERM`. So it fails the goal.
  - A stop before the reap, as product callers do. The test then no longer checks the rule of the README for a reaped child, so it fails the goal.
- **Wider fix:** F, when the evidence names a case of the guard. It fixes the stop of every owned process tree.
- **Previous examples:**
  - Pull request #552, commit `4d48e9810`, of 2026-11-26. A macOS trace of `a_hanging_checkout_filter_is_bounded` showed that `kill(-pgid, sig)` returned EPERM while the root `git` was exiting and its just-forked child had not run `exec` yet. The fix added `GroupOutcome::Refused`, which signals each live member by its identity. A probe went from 12 EPERM failures in 4,800 runs to none in 4,800.
  - `plans/follow-ups/process-table-gone-mapping-test.md` records a Linux case of the same class. `owned_process_group_terminates_descendants_and_closes_pipes` failed when the stop met a reaped process.
- **Related:**
  - `plans/follow-ups/macos-stop-mid-walk-orphans.md`: the same code. Both items concern the macOS stop in `group.rs` and the member signals of `outcome.rs`. A fix of either item must keep the case of the other.
  - `plans/follow-ups/git-helpers-outlive-commands.md`: the same code. It names the walk of the stop in `group.rs`, which Git commands use. A change of the stop for this item also changes the stop of Git commands.
  - `plans/follow-ups/process-table-gone-mapping-test.md`: the same code. It names `classify` in `unix_group_members.rs`, and its option A adds a test seam for `SystemTable::signal`. A regression test of option F here can use that seam.
  - `plans/follow-ups/threaded-test-waits-without-exit.md`: a shared wider fix. Its option C asks for a deadline and a failure message on each wait for a thread that can block. The waits of this test have the deadline, but they fail with `Timeout` and no message. Option A here gives them the message.
  - `plans/follow-ups/detached-node-child-pid-wait-flaky-macos.md`: the same approach. It records another 10 s `Timeout` on the `macos-26` runner of the same day, and its option E also asks for a temporary CI job there. One temporary job can run both repeat runs.
  - `plans/follow-ups/flaky-windows-strict-build-hang.md`: a weak link, a shared fix. A Windows test timed out at 300 s with an unknown source. Its option B prints the live processes of the tree at a deadline, as option A here does. One of its candidates is the Windows form of this failure: a process that keeps the test's pipe open.
- **Recommendation:** E. The source is unknown, and each fix fits only some of the candidate sources. F best protects the codebase, because it fixes the stop of every owned process tree.
- **Action:** ask the user, because no option is clearly best until a reproduction names the source, and the repeat run of E needs CI time on a macOS runner.
