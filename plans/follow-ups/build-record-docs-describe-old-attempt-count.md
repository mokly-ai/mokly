# Build record docs describe the old attempt count

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 23 of the Decision 3 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`.
- **Location:** `docs/protocol/cloud/cloud-build-lifecycle.md:14`, `:30`, `docs/protocol/cloud/cloud-build-api.md:117`, `crates/mkc-store-pg/src/build/requeue.sql:2`.
- **Reason:** Cal asked on 2026-12-02 that every finding of the Decision 3 review becomes a follow-up item, and the right text depends on the decision in `plans/follow-ups/restarted-build-card-mixes-run-output.md`.

- **Terms:**
  - **Clean-stop requeue:** since Decision 3 (Cal's choice of 2026-12-02), an API pod that stops for a deploy puts each attempt before the `publish` step back in the queue without counting it. The store write lowers `attempt` by one, sets `attempt_operation_id` and `deadline_at` to null, and deletes the attempt's log chunks.
- **Background:** The build record section of the lifecycle page defines the `builds` columns and their SQL rules.
- **Problem:** Line 14 defines `attempt` as "attempts started", but requeue lowers it. Line 30 says "The last operation ID and deadline remain after an attempt ends, so its final log writes stay fenced", but requeue clears both, and the stopped run's late writes get `AttemptMismatch` (`crates/mkc-store-pg/src/_tests_/build_pg/requeue_tests.rs:97-104`). `cloud-build-api.md:117` says only that starting an attempt deletes earlier chunks; requeue also deletes them.
- **Impact if no action:** A reader can build a consumer or a test against the old count and fence rules.
- **Root question:** How does the build record define `attempt` and the operation-ID fence after Decision 3?
- **Options:**
  - **C.** Fix the protocol pages: line 14 says `attempt` counts the charged attempts, which a clean-stop requeue lowers again; line 30 says the operation ID and deadline remain after a finished attempt or an infrastructure retry, and a clean-stop requeue clears them and discards late writes; `cloud-build-api.md:117` adds that requeue also deletes the chunks. Effort: Small.
  - **D.** If the restarted-card item takes its option D (a separate refunded count): keep line 14, fix line 30, and define the new count next to `attempt`, as part of that change. Effort: Small.
- **Left out:** Correcting the plan text: the plan was deleted with the pull request of the branch.
- **Wider fix:** None. The `documentation` skill already requires the protocol to describe the current behaviour.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/restarted-build-card-mixes-run-output.md`: decide it first, because its option D changes what line 14 must say.
- **Recommendation:** C, or D if the restarted-card item takes D.
- **Action:** fix after merge, apply C, because Cal asked that the findings of this review become follow-up items.
