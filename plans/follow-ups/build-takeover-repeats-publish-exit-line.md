# A build takeover can repeat the publish exit line

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from finding 5 of the round 1 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`.
- **Location:** `crates/mkc-build-sandbox/src/publish_poll.rs` (`finish_log`), `crates/mkc-build-sandbox/src/process_log.rs` (`exit_line`), `crates/mkc-publications/src/build_worker/sink.rs` (system line appends), `crates/mkc-publications/src/build_worker/finalize.rs` (the outcome transaction), `crates/mkc-publications/src/build_worker/execution.rs` (stop, detach and finalize), `crates/mkc-build-interface/src/runner.rs` (`BuildRunResult`).
- **Reason:** It is a Low, Rare product bug: the outcome and the output bytes stay correct, and only one system line repeats.

- **Terms:**
  - **Supervisor:** the process in the E2B build sandbox that runs the publish command and writes its stdout, stderr, heartbeat and exit status to files.
  - **Takeover:** after the API worker that ran a publish step stops or loses its lease (its database ownership), another worker continues the same attempt and reads the supervisor files from the stored stream offsets.
  - **Exit line:** the system log line `exit <code>` or `exit unknown` that the runner writes after the publish command ends.
  - **Finalization:** the database transaction that records the attempt outcome under the attempt's lease token.
- **Background:** The build row stores the stdout and stderr file offsets that the log holds (`publish_stdout_offset`, `publish_stderr_offset`), and `append.sql` advances them, so a takeover never repeats output bytes. The exit line is a system line with no offset. The runner writes it before the worker finalizes. The `$` line of the publish command has no such problem, because the runner writes it only at launch.
- **Problem:** A worker can append the exit line and then stop or lose its lease before finalization commits: `execution.rs` stops writes and detaches during the final drain, then releases the lease without finalizing. The worker that takes over reads the same exit file and appends a second exit line. No test covers it: the resume test in `crates/mkc-build-sandbox/src/_tests_/runner/resume_tests.rs` asserts one `exit 17`, and `crates/mkc-publications/tests/builds/finalization/takeover_tests.rs` uses a mocked runner.
- **Impact if no action:** Now and then a build log, and the output tail of a failed build's GitHub check, show one publish ending twice. This breaks the rule of `docs/protocol/cloud/cloud-build-lifecycle.md` that the log "neither repeats nor drops publish output" for its system line.
- **Root question:** How does one publish command produce one durable exit line?
- **Options:**
  - **A.** Give the publish exit line a stable identity per attempt and skip a second append in `build_log/append.rs`. It needs a new column or key on log chunks and a migration. Effort: Medium.
  - **B.** Carry the exit status from the runner to the worker in `BuildRunResult` (`Completed` already means exit 0, and `StepFailed` holds the code) and append the exit line in the finalization transaction. The append must follow the lock order of `docs/protocol/cloud/persistence-publication-storage.md` and come before `fail_build_uploads`. Update the system line rule of `docs/protocol/cloud/cloud-build-sandbox.md`. Effort: Medium.
  - **C.** Add one addressed terminal event to the supervisor files with the same offset rules as stdout and stderr. It needs a separate file, because build output can forge a marker in stdout or stderr, and it changes `supervisor.rs` and `publish_supervisor.mjs`. Effort: Large.
- **Left out:** Comparing line text conflates identical exit lines of different commands. Dropping the exit line breaks `docs/protocol/cloud/viewer-builds.md`, which keeps exit codes in the output.
- **Wider fix:** B, because the transaction that records the terminal state also records its visible line, and the `stopped at the time limit` line can take the same path.
- **Previous examples:** `plans/follow-ups/build-warning-lost-when-attempt-task-stops.md` ties a log line to the task that commits the outcome.
- **Related:**
  - `plans/follow-ups/build-supersession-deadlocks-with-log-append.md`: option B adds a log append to finalization, which must take the project and build locks in the documented order.
  - `plans/follow-ups/build-warning-lost-when-attempt-task-stops.md`: same class, and its option A changes `finalize_attempt`.
  - `plans/follow-ups/transaction-callbacks-keep-outer-state.md`: its option B rewrites the same finalization callback.
- **Recommendation:** B. The worker that commits the outcome also owns its exit line, for every trigger: a hand-off, a lease loss or a crash.
- **Action:** fix after merge, apply B, because the defect needs a stop in a narrow window and costs one repeated log line.
