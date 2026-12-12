# Build supersession can deadlock with a log append

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the round 1 review of the branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, which listed it outside its scope.
- **Location:** `crates/mkc-store-pg/src/build/schedule.rs:25-31` (project lock), `crates/mkc-store-pg/src/build/supersede.sql`, `crates/mkc-store-pg/src/build_log/append.rs:94-101` (second build update), `crates/mkc-store-pg/src/build_log/append.sql:6-17` (first build update), `crates/mkc-store-pg/src/retry.rs:42-55`, `crates/mkc-api/tests/github/build_api/request_tests.rs:114-120`.
- **Reason:** The same double update of the build row in the log append exists on `origin/main`, so one fix in its own branch reaches every branch.

- **Terms:**
  - **Supersession:** when a build is scheduled, `supersede.sql` marks every other queued or running build of the same branch or pull request with a different head `superseded`, except reruns and builds with a publication.
  - **Log append:** the transaction that stores one build log chunk. It locks its build row `FOR UPDATE`, updates that row in `append.sql` (sequence and publish offsets), inserts `build_log_chunks`, and updates the row again in `append.rs` (log counters).
  - **Lock order:** the rule in `docs/protocol/cloud/persistence-publication-storage.md`, "Build And Publication Lock Order": workspace, then project, then build, then publications, also for locks that triggers or foreign key checks need.
- **Background:** The build request API and the GitHub push worker schedule a build in one transaction: `schedule.rs` locks the project row `FOR UPDATE`, inserts the build, and runs `supersede.sql`, which locks older builds `FOR UPDATE`. A running attempt appends log chunks at the same time. `builds.project_id` references `projects.id`.
- **Problem:** In one full `cargo nextest run -p mkc-store-pg -p mkc-publications -p mkc-api` on 2026-12-01, the test `request_refusals_cover_unavailable_plan_duplicates_and_pull_eligibility` got HTTP 500 `internal-error` instead of 201 on the POST that supersedes the active build. Postgres logged `deadlock detected`: supersession waited for the append transaction while it locked tuple (0,15) of `builds`, and the append waited for the supersession transaction at `UPDATE "builds" SET "log_head_sequence" = $1, "log_bytes" = $2, "log_elided_bytes" = $3 WHERE ("builds"."id" = $4)`. The likely cause: when a transaction updates a row version that it already updated, PostgreSQL runs the foreign key check again, so the second update takes `FOR KEY SHARE` on the project row, which the scheduler holds `FOR UPDATE`. The append then locks the project after the build, which breaks the lock order. A controlled reproduction has not confirmed it yet.
- **Impact if no action:** Now and then a build request returns 500, or a push delivery fails and waits for its retry. The gate can fail on this test now and then.
- **Root question:** How do build scheduling and log appends take the project and build locks in one order?
- **Options:**
  - **A.** Retry the scheduling transaction on a deadlock. `retry.rs` matches Diesel error kinds, and Diesel maps `40P01` to `Unknown`, so the retry must match the message text. It hides the cycle. Effort: Small.
  - **B.** Make the log append update its build row once: fold the counter update of `append.rs` into the statement of `append.sql`. No second update of a row version that the transaction made, so no second foreign key check. Add a Postgres test that overlaps scheduling and an append with the harness in `crates/mkc-publications/tests/builds/completion_locks/`. Effort: Small.
  - **C.** Make the log append key-share-lock the project before it locks the build, as build upload completion does in `crates/mkc-store-pg/src/build_grant_locks.rs:18-33`. It follows the documented lock order for every later change of the append. Effort: Small.
- **Left out:** Moving the log counters to their own table needs a migration, and B or C removes the cycle without one. Ignoring the failure in the test hides a product 500.
- **Wider fix:** C, because the append then takes the project before the build whatever statements it runs later.
- **Previous examples:** Build upload completion locks the project before the build for this reason (`build_grant_locks.rs`, and the lock order page).
- **Related:**
  - `plans/follow-ups/build-takeover-repeats-publish-exit-line.md`: its option B adds a log append to finalization, which must follow the same order.
  - [flaky-mkc-api-build-request-refusals.md](./flaky-mkc-api-build-request-refusals.md) and [superseding-build-request-can-answer-500.md](./superseding-build-request-can-answer-500.md): the same test also failed in CI. Those runs recorded the HTTP 500 and left the database error unknown.
  - `plans/follow-ups/runner-command-queue-writes-skip-the-record-lock.md`: the same class, a 40P01 deadlock of writes outside one lock order that the store does not retry; its option D locks the parent record first, as option C here does. A deadlock retry in `crates/mkc-store-pg/src/retry.rs` would also reach the runner store, which uses that `Backoff`.
  - `plans/follow-ups/supersession-lock-order-test-flakes.md`: option B of this item adds a test with the `completion_locks` harness, whose copy of `wait_for_lock` accepts a wait on any lock. That item changes the copy.
- **Recommendation:** C. It matches the existing fix of upload completion and keeps the documented lock order.
- **Action:** fix after merge, apply C, because the double update predates the takeover branch, and a separate branch fixes it for every branch.
