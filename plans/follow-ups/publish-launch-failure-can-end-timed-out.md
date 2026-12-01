# Publish launch failure can end timed out

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from finding 17 of the round 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, and its check problem 17a.
- **Location:** `crates/mkc-build-sandbox/src/supervisor.rs:61-84` (launcher request and its wait), `crates/mkc-build-sandbox/src/publish_run.rs:97-101` (polling starts after the reply), `crates/mkc-build-sandbox/src/publish_status.rs:57-94`, `crates/mkc-build-sandbox/src/publish_poll.rs:87`, `crates/mkc-build-sandbox/src/_tests_/runner/publish_launch_tests.rs`, `docs/protocol/cloud/cloud-build-takeover.md:74-89`.
- **Reason:** Both review fix rounds of the branch were used, and the problem is not critical: the publish never ran, so no data is lost.

- **Terms:**
  - **Launcher:** the short sandbox process that the worker starts through E2B. It spawns the detached publish supervisor and exits.
  - **Launch intent:** the database record that the worker writes before dispatch. From then on, another worker may take the attempt over.
  - **Heartbeat:** the file that the supervisor writes right after it creates its directory and then updates. A heartbeat older than 60 seconds while the worker waits ends the step as `Infrastructure`, an automatic retry.
- **Background:** After launch intent, every ambiguous launcher reply (lost, timed out, overflowing or signalled) goes to the supervisor files, and the worker never dispatches again. The launcher wait lasts up to `min(remaining budget, 300 s)` (`PROCESS_RUN_MAX_DEADLINE` of `sandbox-interface`). Polling, and with it the 60-second heartbeat limit, starts only after that reply. A record still missing 30 seconds after the attempt deadline gives `TimedOut`.
- **Problem:** When a launch that never started the supervisor is dispatched near the deadline, or its reply takes minutes, the record window ends before the heartbeat limit can fire, and the step ends `TimedOut` instead of `Infrastructure`. Check problem 17a: no test runs an ambiguous launcher reply whose supervisor never writes a heartbeat.
- **Screenshot:** On the branch build card of this failed launch, the review marked the 30-minute-limit cause and the **Try again** action.
- **Impact if no action:** A launch failure near the deadline ends the build as timed out, and the user must retry by hand.
- **Root question:** How does an attempt whose publish never started keep its automatic retry while the attempt still had time to run publish?
- **Options:**
  - **A.** Keep the code and only state the rule. A missed launch near the deadline still needs a manual retry. Effort: Small.
  - **B.** With no record, treat the launch as unconfirmed unless this worker read a heartbeat, and retry it as `Infrastructure`. A late resume does not have that memory. Effort: Medium.
  - **C.** After dispatch, only an explicit timeout record gives a deadline outcome; every unresolved end retries as `Infrastructure`. Changes the deadline row of the poll table, and must come after the escaped-pipe fix, or a lost record retries a 30-minute attempt. Effort: Medium.
  - **D.** When the record window ends without a record, read the heartbeat file once; a missing file means the supervisor never started, so `Infrastructure`; a present file keeps `TimedOut`. Works for every worker. Adds a row to the poll table. Effort: Small.
  - **E.** Cap the launcher wait at a short fixed limit, about 15 to 30 seconds, instead of `min(budget, 300 s)`. The heartbeat rule then gives `Infrastructure` unless dispatch came within about one minute of the deadline, where a started publish would also reach the time limit. Add a paused-clock test for an ambiguous reply with no heartbeat. A launcher slower than the cap becomes an ambiguous reply, which the heartbeat settles. No requirement changes. Effort: Small.
  - **F.** Poll `status.wait()` together with the pending launcher request, so the 60-second limit counts from dispatch. Adds concurrency in the launch path. Effort: Medium.
- **Left out:** A repeat launch: no budget is left to run publish in this window, and it risks a second publish. A provider launch operation keyed by attempt: Large, and D gives the same proof with one read. A longer record window: it raises a time limit for a result that D gives with one read.
- **Wider fix:** C, blocked: it changes the deadline row of the poll table and needs the escaped-pipe fix first.
- **Previous examples:** `1f2f00024` added diagnostics for infrastructure retries, including attempts that could not reach the runner.
- **Related:** `plans/follow-ups/publish-record-window-misses-last-record.md`, the same code: both decide what the window end means; D fits inside its final lookup. `plans/follow-ups/publish-supervisor-deadline-ignores-launch-delay.md`, the same launch call: change the launcher wait and the absolute cutoff in one change. `plans/follow-ups/publish-supervisor-record-waits-for-escaped-pipes.md`: C must wait for it.
- **Recommendation:** E. It removes the only case in which a launch that never started loses real budget, with the protocol's own heartbeat rule and no requirement change.
- **Action:** fix after merge, apply E, because both review fix rounds of the branch were used and the problem is not critical.
