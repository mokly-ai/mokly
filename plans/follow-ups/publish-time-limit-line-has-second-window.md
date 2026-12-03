# Publish time-limit line has a second window

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from finding 18 of the round 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`.
- **Location:** `crates/mkc-build-sandbox/src/publish_run.rs:68-82` (the time-limit write after the run), `:123` (final delivery cutoff), `:163-184` (deadline at launch), `crates/mkc-build-sandbox/src/publish_poll.rs` (`finish_log`), `crates/mkc-build-sandbox/src/output.rs:106`, `docs/protocol/cloud/cloud-build-takeover.md:91-92`.
- **Reason:** Both review fix rounds of the branch were used, and the problem is not critical: the outcome and the log stay correct.

- **Terms:**
  - **Time-limit line:** the system log line `stopped at the time limit` that every deadline outcome writes (`docs/protocol/cloud/cloud-build-sandbox.md:87-89`).
  - **Final delivery:** after polling ends, the runner waits for the log writer to store the last output, until 30 seconds after the later of the attempt deadline and the end of polling (`PUBLISH_GRACE`).
- **Background:** Commit `265c2ed35` added the 30-second final delivery cutoff and moved the time-limit line out of `finish_log` into `run()`, so that every deadline end writes it. `run()` writes the line with its own new 30-second timer after final delivery. Before that, the line went through the writer under one cutoff, as checkout and install still do (`output.rs:106`). On a deadline before the launch, `launch()` returns `TimedOut` before a writer or a poll exists.
- **Problem:** A slow sink can use the full final delivery window and then nearly a second 30-second window for the time-limit line.
- **Impact if no action:** A timed-out attempt can hold its worker slot and delay its result for up to 30 seconds past the documented delivery limit.
- **Root question:** How does a timed-out publish deliver all its final log lines, the time-limit line included, within the one documented delivery window?
- **Options:**
  - **A.** Pass the same absolute delivery cutoff to the separate time-limit write. Keeps two write paths, and each later final write must know the cutoff. Effort: Small.
  - **B.** Queue the time-limit line with the final output through the same writer. As written, it does not cover the deadline before the launch, which has no writer. Effort: Small.
  - **C.** Write the line in the finalization transaction. Also stops the line from repeating after a takeover, but changes finalization and its lock order. Effort: Medium.
  - **D.** B with the launch path made explicit: on the poll path, queue the line in `finish_log` after `log.truncate()`; on a deadline before the launch, write the line directly under `attempt.max(now) + PUBLISH_GRACE`; remove the write after the run. Add two paused-clock tests: a timed-out poll with a slow sink ends by the single cutoff, and a deadline at launch still writes the line. Cost: a stalled sink turns a few more timed-out runs into `Infrastructure` retries. Effort: Small.
  - **E.** Keep the code and allow the second window in `cloud-build-takeover.md:91-92`. Changes a requirement. Effort: Small.
- **Left out:** A smaller second timer still lets the two writes pass one cutoff. A fixed cap from the stored deadline cuts a long final drain that the read-progress rule allows.
- **Wider fix:** C, with option B of `plans/follow-ups/build-takeover-repeats-publish-exit-line.md`, which also writes the final lines in the finalization transaction.
- **Previous examples:** `plans/follow-ups/build-takeover-repeats-publish-exit-line.md` describes another result of writing ending lines separately.
- **Related:** `plans/follow-ups/build-takeover-repeats-publish-exit-line.md`, shared wider fix. `plans/follow-ups/publish-supervisor-deadline-ignores-launch-delay.md`: its options D and E set the deadline label only at finalization, which needs C here.
- **Recommendation:** D. It bounds every final line with the one writer cutoff and keeps the line on the launch path.
- **Action:** fix after merge, apply D, because both review fix rounds of the branch were used and the problem is not critical.
