# Publish supervisor record waits for escaped pipes

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from finding 15 of the round 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, and its check problem 15a.
- **Location:** `crates/mkc-build-sandbox/src/publish_supervisor.mjs:36`, `:56-59`, `:63-66`, `:71-94`, `crates/mkc-build-sandbox/tests/fixtures/publish_supervisor_fixture.mjs:34-41`, `crates/mkc-build-sandbox/src/publish_status.rs:71-94`, `crates/mkc-build-sandbox/src/publish_poll.rs:87`, `:101-115`.
- **Reason:** Both review fix rounds of the branch were used, and the problem is not critical: it is Rare, it is not a security problem, and it loses no stored data.

- **Terms:**
  - **Supervisor:** the detached Node process in the E2B build sandbox that runs the publish command, pipes its stdout and stderr into two files, and writes an atomic exit or timeout record.
  - **Record window:** the worker waits for the record until 30 seconds after the attempt deadline. A missing record then gives `TimedOut`.
  - **Late resume:** a takeover worker that starts after the record window. It makes one record read and at most one output read for each stream.
- **Background:** The supervisor writes the record only after the child's `close` event and the end of both output pipelines. At its deadline it kills only the publish process group. The test descendant in the fixture stays in that group, so no test covers a process in another session or group. Every child of the Mokly CLI gets piped or null stdio (for example `crates/mokly-sidecar/src/process_factory.rs:103-105`), so only an unusual publish tree holds the supervisor's pipes. On `origin/main`, the worker's own timer ended the stream at the deadline, so a held pipe could not delay the result. The sandbox lifetime ends an escaped process at most about 120 seconds after the deadline (`crates/mkc-build-sandbox/src/start.rs:55`), and the API refuses its uploads after the deadline.
- **Problem:** A descendant in a separate session or group survives the group kill and keeps a pipe open, so no timeout record comes; the worker returns `TimedOut` at the deadline plus 30 seconds, and a late resume loses the rest of the log. Check problem 15a: the same wait blocks the exit record after a normal exit of the publish command, so a CLI failure ends `TimedOut` at the deadline plus 30 seconds instead of `failed` with its cause (High, Rare). A committed upload still ends `published`, but only after the deadline.
- **Impact if no action:** A publish tree that leaves an escaped writer turns a CLI failure into a time-limit result and can lose the end of the log on a late takeover.
- **Root question:** How does an attempt get its publish result and its complete log on time when a process outside the publish group keeps an output open?
- **Options:**
  - **A.** After the kill only, bound pipe collection, close the remaining inputs, flush the captured bytes, and write the timeout record. Does not cover a normal exit. Effort: Medium.
  - **B.** A supervisor helper from `mokly-platform` that owns and stops the full process tree, including other sessions. Adds a build-template artifact, and still needs a bound. Effort: Large.
  - **C.** Put publish in a provider-managed Linux control group. Needs E2B support. Effort: Large.
  - **D.** A on both paths: wait for the `exit` event of the publish command, not `close`; after a normal exit or the kill, give the pipes a bound of a few seconds; then stop reading, end and flush both files, and write the exit or timeout record. The bound must end the collection without reaching the `catch` that exits with no record (a destroyed source makes `pipeline` reject). The bound must end well inside the 30-second record window. Test an escaped descendant at the deadline and after a normal exit. Cost: a process in the group that writes after the leader exits loses its output past the bound. Effort: Medium.
  - **E.** Open both output files in the supervisor and give them to the publish command as stdout and stderr, with no pipes. Write the record after `exit`. Risk: a command that writes to `/dev/stderr` by path truncates the log file. Effort: Medium.
  - **F.** The worker drains both files at full rate before it returns `TimedOut` for a missing record, also on a late resume, bounded by the read-progress limit. Keeps the log tail but still gives no record. Effort: Small.
- **Left out:** A longer record window: an escaped writer can hold the pipe for the life of the sandbox. Repeating the group signal: it cannot reach another session. A `/proc` sweep: it still needs the bound of D for each process that it misses.
- **Wider fix:** D. It bounds the record on every path, whatever holds the pipes.
- **Previous examples:** `1ac39faf1` fixed escaped Yarn Classic lifecycle scripts. `44eda16b8` bounded cleanup when a descendant still held a pipe (`crates/mokly-compare/tests/held_pipe_tests.rs:25`). `docs/protocol/mokly-base-install-processes.md:72-80` decided a bounded wait after a stop.
- **Related:** `plans/follow-ups/publish-supervisor-deadline-ignores-launch-delay.md`, the same code (`supervise()`); build them in one change. `plans/follow-ups/publish-record-window-misses-last-record.md`, the same record window.
- **Recommendation:** D. It bounds the same wait after a normal exit for almost the same cost as A.
- **Action:** fix after merge, apply D, because both review fix rounds of the branch were used and the problem is not critical.
