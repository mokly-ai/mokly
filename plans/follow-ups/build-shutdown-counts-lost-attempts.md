# Build shutdown counts the attempts that it drops

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from finding 5 of the `ea1ea2a8` review in the deleted `plans/cloud-builds.md`, which the user moved to post-merge follow-up, on the branch `calummoore/plans-skill-update`. Updated 2026-12-01 with finding 13 of the build takeover review, on the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, which has the same cause.
- **Location:** `crates/mkc-api/src/build_runtime.rs:40-55`, `crates/mkc-publications/src/build_worker/claim.rs`, `crates/mkc-publications/src/build_worker/execution.rs:41-47`, `docs/protocol/cloud/cloud-build-lifecycle.md` (sections "Worker Stop And Takeover" and the second decision under it), and `docs/ops/deploy.md:826-831`.
- **Reason:** The user chose on 2026-12-01 that a dropped attempt before the takeover point counts as one of the five attempts. Finding 13 needs that rule to change, which only the user can approve.
- **Checked:** 2026-12-01, at commit `265c2ed35`. The problem is still open in the narrower form below.
- **Category:** Product bug.

- **Terms:**
  - **Attempt:** One run of a build in a sandbox. A build has five attempts.
  - **Lease:** The two-minute ownership of a running attempt, which the worker renews every 30 seconds.
  - **Claim:** The database transaction in which a worker takes a queued build and starts a new attempt. The start sets the attempt number, the upload grant and the 30-minute deadline.
  - **Takeover point:** The `publish` step with a recorded sandbox. A stopping worker hands off an attempt at this point, and another worker continues it.
- **Background:** The list below gives the facts.
  - The API process runs the build worker. On `SIGINT` or `SIGTERM` it stops claiming builds, hands off its publish attempts, and drops every attempt before the takeover point (`docs/protocol/cloud/cloud-build-lifecycle.md`, "Hand-off").
  - A dropped attempt keeps its lease until it expires (up to two minutes). Recovery then counts it as an infrastructure failure, and the requeue waits a backoff of 60 to 480 seconds. The fifth lost attempt fails the build with the cause `infrastructure`.
  - The user's decision of 2026-12-01 keeps this count: "An attempt that loses its worker before its takeover point is recovered and retried, and it counts as one of the five attempts."
  - The test `shutdown_drops_an_install_run_and_leaves_its_lease_to_expire` in `crates/mkc-publications/src/_tests_/build_worker/lease_tests.rs` checks the current rule.
  - Finding 13: the build loop checks the stop flag before it enters the blocking claim (`build_runtime.rs:42` and `:49`). A claim that is already waiting on the database can start a queued build after the stop signal. `run_attempt` then sees the stop and returns before checkout (`execution.rs:44-47`). A claim that outlives the 15-second hand-off limit can also commit after its loop is gone, and then no task runs the attempt.
  - Both claim queries lock rows with `SKIP LOCKED`, so a claim seldom blocks inside a statement. The check-outbox upsert of the claim can wait on a row lock (`crates/mkc-store-pg/src/build_check.rs`).
- **Problem:** A routine deploy costs each build in checkout or install one attempt and several minutes, although the build did not fail. A claim that is in progress at the stop can also start a build that nobody runs, which costs an attempt with no work done.
- **Impact if no action:** Each deploy delays builds before `publish` by the rest of the lease, the recovery poll and the backoff, and spends their attempts. Frequent deploys can fail a build with `infrastructure`.
- **Root question:** What should a clean shutdown cost a build that it stops before the takeover point?
- **Options:**
  - **A.** Keep the count. Pass the stop signal into the claim transaction and recheck it as the last step before the commit, with a rollback. A small window stays between that check and the commit. Effort: Medium.
  - **E.** A, and a stopping worker releases the lease at once when it drops an attempt before the takeover point (`AttemptSink::release` in `crates/mkc-publications/src/build_worker/lease.rs`, which the hand-off already uses). Another replica then recovers the build at its next claim poll (2 seconds), not up to two minutes later. The attempt still counts, and the backoff stays. The "Hand-off" text and the `lease_tests.rs` test above change. Effort: Medium.
  - **F.** A stopping worker requeues each attempt that it drops before the takeover point, at once and without a count. One transaction under the live lease makes the build due, restores the attempt number, deletes the unused upload grant, clears the lease and bumps the check outbox. The claim task also calls it when the stop arrived during the claim, which covers a claim that outlives the hand-off limit. A crash still counts. Reconciliation removes a sandbox that the attempt made. The log of the earlier attempt, which the start deleted, does not come back. The second decision under "Worker Stop And Takeover" and `docs/ops/deploy.md:829-830` change. Effort: Medium.
- **Left out:**
  - Change nothing: each deploy keeps costing attempts, and the claim race stays.
  - Let a claimed attempt run to a safe point before the process exits: the user rejected this drain on 2026-12-01, because an attempt can run for 30 minutes.
  - Make the claim cancellable: a cancel cannot stop a commit that is in progress, so it adds little over A.
- **Wider fix:** F. It removes the cost at every moment of the stop, not only during a claim.
- **Previous examples:** Finding 5 of the `ea1ea2a8` review recorded the same cost before the takeover existed.
- **Recommendation:** F. A clean shutdown is Mokly's own action, so it should not spend a build's attempts, and F also closes the claim race. If the user keeps the count, apply E.
- **Action:** ask the user, because F changes the count rule that the user chose on 2026-12-01. Confirm the stop signal of the API in the Helm chart and the image (`STOPSIGNAL SIGINT`) before you implement.

Source: [Milestone 12](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L1146-L1160) and [the post-merge notes](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/cloud-builds.md?plain=1#L2245-L2275) of the deleted plan.
