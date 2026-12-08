# Restarted build card mixes run output

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 21 of the Decision 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`.
- **Location:** `crates/mkc-store-pg/src/build/requeue.sql:2`, `crates/mkc-store-pg/src/build_log/read.rs:44-61`, `packages/app/src/viewer/build-log.ts:91-99`, `packages/app/src/viewer/build-follow.ts:90`, `:139`, `docs/protocol/cloud/viewer-builds.md` ("Output And Read Ordering"), `docs/protocol/cloud/cloud-build-lifecycle.md:14`, `:206`.
- **Reason:** Cal asked on 2026-12-02 that every finding of the Decision 3 review becomes a follow-up item, and the recommended option changes a protocol requirement and needs a migration.

- **Terms:**
  - **Clean-stop requeue:** since Decision 3 (Cal's choice of 2026-12-02), an API pod that stops for a deploy puts each attempt before the `publish` step back in the queue without counting it. The store write lowers `attempt` by one and deletes the attempt's log chunks.
  - **Log sequence:** the number of each output chunk of a build. `log_sequence` is never reset.
  - **Build card:** the viewer card that follows a running build. It polls the build and the log every 3 seconds and asks for chunks after the last sequence that it holds.
- **Background:** The viewer clears its held output when it sees a chunk from a larger attempt. Before Decision 3, only `start_attempt` cleared a build's log, and it always raised `attempt`, so the clear and the larger number came together. Lease-expiry recovery and infrastructure retries keep the number while queued, and the next start raises it. Takeover keeps the number and the log, which is right because the run continues.
- **Problem:** After a clean-stop requeue, the restart gets the same attempt number again, and its chunks get higher sequences than the card's last one. On an empty poll the server returns `nextAfter = after`, so the card gets no sign that the log was cleared, and `receiveWindow` appends the restart's chunks after the discarded ones.
- **Screenshot:** On the cloud build card after a clean-stop restart, the review marked the discarded run's lines above the restarted run's lines in **Output**.
- **Impact if no action:** After each deploy that restarts a build in checkout or install, an open build card shows output from two runs in one log. A fresh read shows only the restart.
- **Root question:** When the server discards a run's log and starts a new run of the same build, how does an open card tell the runs apart?
- **Options:**
  - **A.** Use the first retained chunk as a consistency check before and after each incremental read, and read from the start when it changes. Adds requests to every 3-second poll. Effort: Medium.
  - **B.** Return the first retained sequence with each log window, so the viewer detects a reset from the same snapshot. Changes the API and the generated client. Effort: Medium.
  - **C.** Store a log generation that changes whenever the server clears the log, and return it with each window. Works before the restart writes output. Effort: Large.
  - **D.** Keep `attempt` as an increasing run number, and count refunded attempts in a separate column such as `refunded_attempts`. The five-attempt limit, the backoff and the warning use the charged count (`attempt - refunded_attempts`). Requeue adds one refund instead of lowering `attempt`. The existing viewer rule then holds with no client or API change. Needs a migration with a reversing `down.sql`, store changes, and a change to `outcome.rs::infrastructure`. The GitHub check and the warning show the run number. Changes the lifecycle rule "restores the attempt count" (`cloud-build-lifecycle.md:206`), so the user decides. Effort: Medium.
  - **E.** Tie the held output to the build's `startedAt`: requeue clears it, and the start sets a new one in the transaction that deletes the chunks. When a build read shows another `startedAt`, the card drops its output and reads from sequence 0. The card must read the build before the log. Mixed output can show for up to one poll. Effort: Small.
- **Left out:** Resetting only on seeing `queued` misses a restart between polls.
- **Wider fix:** C. It still works if a later server change clears the log without a new run.
- **Previous examples:** `packages/app/src/_tests_/viewer/build-log.test.ts:43` covers a replacement with a larger attempt number.
- **Related:** `plans/follow-ups/build-record-docs-describe-old-attempt-count.md`: with D, the "attempts started" definition stays true, and that item shrinks to the operation-ID sentence and the new count. `plans/follow-ups/build-shutdown-loses-stop-work-at-exit.md`: each requeue that it saves shows this problem. `plans/follow-ups/settled-build-card-keeps-live-socket.md`: the same code, only under option E here. Option E changes the order of the reads in `poll` of `followBuild`, and the recommended option of that item makes the same follower report whether it follows. One branch rebases on the other. Option D here changes no viewer code.
- **Recommendation:** D. It fixes the run identity where it lives, keeps the one viewer rule that the contract already states, and adds no requests. Without a migration, choose E.
- **Action:** ask the user, because D changes the lifecycle rule that a requeue restores the attempt count and adds a migration.
