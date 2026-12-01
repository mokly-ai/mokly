# Publish record window misses its last record

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from finding 16 of the round 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, and its check problem 16a.
- **Location:** `crates/mkc-build-sandbox/src/publish_status.rs:71-94` (`wait_for_record`), `crates/mkc-build-sandbox/src/publish_poll.rs:82-87`, `crates/mkc-build-sandbox/src/supervisor.rs:121` (record read), `docs/protocol/cloud/cloud-build-takeover.md:74-80`, `:104-106`.
- **Reason:** Both review fix rounds of the branch were used, and the problem is not critical: it is Rare and loses at most about one second of log output.

- **Terms:**
  - **Terminal record:** the file that the publish supervisor in the E2B sandbox writes atomically with the exit code or `timeout`.
  - **Record window:** every worker, first run or takeover, waits for the terminal record until 30 seconds after the attempt deadline (`PUBLISH_GRACE` in `publish_status.rs:13`). A worker that starts after the window makes one bounded record read.
- **Background:** The worker samples the record once per second (`POLL_INTERVAL`). The supervisor writes an exit code only when the command closes before its own deadline, and `timeout` otherwise, which gives the same `TimedOut` as a missing record. So an exit code lands late in the window only after a long launch delay or a flush stall of about 29 seconds. The 30-second window is an agent design call of 2026-12-01, not a user decision.
- **Problem:** The poll returns its last sample at the window end without one more read. A record written in the final poll interval is missed, and the worker reports `TimedOut`, while a later takeover would read the exit. Check problem 16a (Medium, Rare): the last record read before the window end gets only the rest of the window as its time limit (`publish_status.rs:74`, `:86`), and a read that the window end cuts short counts as a failed read. So a takeover that starts less than one read latency before the window end gets `Infrastructure` even when a record exists, and a window that ends without a record ends `Infrastructure` or `TimedOut` depending on where its last tick falls.
- **Impact if no action:** The first worker and a later takeover can disagree on the result, and a rare build retries as an infrastructure failure although its record exists.
- **Root question:** How does every worker decide the publish result from the state of the terminal record at the end of the record window, whatever its poll phase and read latency?
- **Options:**
  - **A.** After every last sample that is not a present record, including a read that the window end cut short, run one final bounded lookup (the late-start lookup), and let its result decide. Can add one bounded read to an active worker's wait. Effort: Small.
  - **B.** A sandbox-side wait that observes the record at the cutoff and reports it. Needs a new helper and still needs a final read when its reply is lost. Effort: Medium.
  - **D.** Keep the code and state the sampling in the poll table. The first worker and a takeover can still disagree, and 16a stays. Effort: Small.
  - **E.** The supervisor writes its UTC time into the record, and every reader accepts a record written by the window end. Adds a sandbox clock dependency. Effort: Medium.
- **Left out:** Faster polling near the window end keeps the gap and the cut read. A longer window moves both symptoms.
- **Wider fix:** A. One final read in the single reader that every worker uses closes the class at any poll phase, read latency and start time.
- **Previous examples:** Finding 9 of round 2 of the same branch: a read that raced the deadline lost an existing exit. Its fix moved the race to the window end.
- **Related:** `plans/follow-ups/publish-launch-failure-can-end-timed-out.md`, the same code: what a missing record at the window end means. Its option D (a heartbeat read at the cutoff) fits inside A's final lookup. `plans/follow-ups/publish-supervisor-record-waits-for-escaped-pipes.md`: its pipe bound must end well inside the window, less one poll interval and one read limit.
- **Recommendation:** A. Both workers get the same final lookup through the existing reader, and A also fixes 16a.
- **Action:** fix after merge, apply A, because both review fix rounds of the branch were used and the problem is not critical. Record the final lookup in the poll table of `cloud-build-takeover.md`.
