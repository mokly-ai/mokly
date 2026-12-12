# Build request supersede flakes with internal error

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from CI run 46544477251 of pull request #626, branch `calummoore/storybook-track-h-storybook-setup-on-mc34`.
- **Location:** `crates/mkc-api/tests/github/build_api/request_tests.rs:69-202`: the test, with the failed request at lines 113-120. `crates/mkc-api/tests/github/harness.rs:134-139`: the 20 ms worker pauses, and `:227`: the failed assertion. `crates/mkc-api/tests/github/harness_settings.rs:46`: the build slots of the test server. `crates/mkc-api/src/builds/scheduling.rs:65-140`: the scheduling transaction. `crates/mkc-store-pg/src/retry.rs:19-55`: the retry budget. `crates/mkc-store-pg/src/build/schedule.rs:25-65` and `crates/mkc-store-pg/src/build/supersede.sql`: the supersede. `crates/mkc-publications/src/build_worker/claim.rs:51-168`: the claim transaction. `crates/mkc-api/src/application_server.rs:78-106`: the worker loops of the server.
- **Reason:** The test fails on `main` too, so one fix in its own branch reaches every open branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Supersede:** a build request for a new head of a branch marks the queued or running build of that branch `superseded`, in `crates/mkc-store-pg/src/build/supersede.sql`.
  - **Worker loop:** a loop of the API process that polls the database for work and pauses between passes, such as the build claim loop.
  - **Retry budget:** the store runs a transaction at most eight times, and it repeats it only after a serialization failure or a unique violation.
  - **Serialization failure:** the Postgres error 40001, which a serializable transaction gets when a concurrent transaction changed the data that it reads or writes.
- **Background:**
  - The test `github::build_api::request_tests::request_refusals_cover_unavailable_plan_duplicates_and_pull_eligibility` sends `POST /v1/projects/{id}/builds`, the operation `requestBuild`. It uses a real API server and a scratch Postgres schema.
  - It runs in the CI job "Workspace checks (Rust)". Nextest runs it in the test group `mkc-api-database-scenarios` of `.config/nextest.toml`, one GitHub or billing scenario at a time. Other Postgres tests run beside it in their own schemas.
  - The test starts the harness with `Harness::start_with_build_mode(RunMode::Wait)`. In that mode, a started build records its step and one log chunk, then waits for a detach request, in `crates/mkc-api/tests/github/build_provider.rs:109-126`.
  - The first four requests of the test and their expected answers:
    1. A private project without the Team plan: 400 `plan-required`.
    2. With the Team plan, the branch `topic` at the head `"b".repeat(40)`: 201.
    3. The same request again: 409 `build-already-active`.
    4. The branch `topic` at the new head `"c".repeat(40)`: 201. Then the test expects the build of the second request to be superseded.
  - `request` in `crates/mkc-api/src/builds/scheduling.rs:41-145` reads the access and asks the GitHub double for the head. Then it runs one serializable store transaction, at lines 65-140.
  - That transaction records the head, refuses a published or active head, and calls the scheduler. The store scheduler, in `crates/mkc-store-pg/src/build/schedule.rs:25-65`, locks the project row and inserts the new build.
  - Then `supersede.sql` locks and updates the older build of the same branch, and it bumps the `build_checks` row of that build. The scheduler then bumps the `build_checks` row of the new build.
  - `crates/mkc-api/src/builds/transaction.rs` gives each internal error of the work to the store. It turns the error that the store returns into `ApiError::Internal`, which the API answers with 500 and the reason `internal-error`.
  - The retry budget is in `crates/mkc-store-pg/src/retry.rs:19-55`. The base delays between attempts are 5, 10, 20, 40, 80, 160, and 250 ms, each plus a jitter of up to the same delay. So eight failed attempts wait 565 to 1,130 ms in total. Each other error returns at once.
  - The harness sets the GitHub delivery, check delivery, and build claim pauses to 20 ms, at `crates/mkc-api/tests/github/harness.rs:134-139`. The production pauses are 1 s, 5 s, and 2 s, in `crates/mkc-api/src/worker_intervals.rs:27-30`.
  - So during the test, these three loops run every 20 ms. The build claim loop pauses only after a claim that finds no build.
  - The other loops keep longer pauses: 1 s for billing delivery, 60 s for seats, and 300 s for build reconciliation. They are in `crates/mkc-api/src/worker_intervals.rs:28`, `crates/mkc-api/src/billing_runtime.rs:84` and `crates/mkc-api/src/build_runtime.rs:122`.
  - The writes of the loops use serializable transactions, and their reads use READ COMMITTED, in `crates/mkc-store-pg/src/transaction.rs:11` and `:25-29`.
  - The build claim loop claims the queued `topic` build, starts it, and bumps its `build_checks` row, in `crates/mkc-publications/src/build_worker/claim.rs:51-168`. The started build then writes its step and its log chunk to the same build row.
  - Each log chunk is one transaction that locks and updates the build row, in `crates/mkc-publications/src/build_worker/sink.rs:151-197` and `crates/mkc-store-pg/src/build_log/append.rs:40-47`, `:60-70` and `:92-99`. A real build writes many chunks, at the rate of its output.
  - The check delivery loop claims and acknowledges `build_checks` rows, in `crates/mkc-publications/src/build_check_worker.rs:37-92`.
  - The server builds the check delivery and build claim loops at `crates/mkc-api/src/application_server.rs:78-90`. A return from a serving loop at `:96-105` requests build shutdown through `serve_with_handoff` at `:110-133`.
  - Two test settings can keep these loops away from the build rows, with no product change:
    - The harness gives the server 4 build slots, with `per_process: 4` at `crates/mkc-api/tests/github/harness_settings.rs:46`. The slots are a semaphore, at `crates/mkc-publications/src/build_worker/service.rs:155`. With 0 slots, each claim returns Idle before it opens a transaction, at `crates/mkc-publications/src/build_worker/claim.rs:33-36`.
    - The check delivery loop runs one pass and then sleeps for its pause, at `crates/mkc-api/src/check_runtime.rs:70-75`. With a pause longer than the test, it runs only its pass at the start of the server. The test schedules its first build after the sign-in and the project installation.
  - PR #528, commit `11de432c2` of 2026-11-25, kept the production pauses for the check delivery and build claim loops. The message of PR #556 says why: 20 ms "made build tests fail with 'could not serialize access due to concurrent update'".
  - PR #556, commit `1578b776f` of 2026-11-26, made `Harness::queries`, at `harness.rs:194-199`, give each store error to the store, which retries it. Then it set both pauses to 20 ms. The transaction of the request already gave its errors to the store.
  - The router logs each error response through `rpc_error::axum::log_errors`, at `crates/mkc-api/src/router.rs:202`. The log line holds the request ID and a report of the source chain of the error.
  - No file of the `github_tests` binary installs a `tracing` subscriber, so a failed test does not print that log line. `crates/mkc-api/tests/browser_build/server.rs:31-34` shows a test server that installs one.
  - The failures:
    - On 2026-12-08, a local `cargo xtask check --suite cloud-rust` run on the branch `calummoore/agents-panel-m45-github-token-for-each-4bq8` at commit `651e55269`, on a machine with 4 CPUs, failed the test after 10.6 seconds with the same four responses, `requestBuild 400`, `201`, `409` and `500`, and the same assertion, now at `crates/mkc-api/tests/github/harness.rs:253:5`. Nextest had passed 1,597 of 1,598 tests, then cancelled the rest. The test passed alone right after, in 3.9 seconds. That branch changes the GitHub HTTP request of `mkc-github` and the model gateway, but not the build request or the supersede.
    - On 2026-12-01, CI run https://github.com/mokly-ai/mokly/actions/runs/46544477251 of pull request #626 failed the test. It ran the branch `calummoore/storybook-track-h-storybook-setup-on-mc34` at commit `be1ed535f`.
    - The failed job was attempt 1 of "Workspace checks (Rust)", step "Verify the partition". The test panicked at `crates/mkc-api/tests/github/harness.rs:227:5`:

      ```text
      assertion `left == right` failed: {"error":{"code":"internal","reason":"internal-error","message":"Please try again shortly.","request_id":"f2711f00-2975-4ea7-9b07-84e102a1d52c"}}
        left: 500
       right: 201
      ```

    - The contract responses before the panic were `requestBuild 400`, `requestBuild 201`, `requestBuild 409`, and `requestBuild 500`. So the fourth request failed, the supersede at `request_tests.rs:113-120`.
    - In attempt 1, nextest ran 1,185 of 1,361 tests: 1,184 passed and 1 failed. Then it cancelled the other tests. The rerun of the failed job passed.
    - The branch changes no `mkc-` crate and no crate in the dependency closure of `mkc-api`, and `Cargo.lock` is unchanged. The branch changes `mokly-catalogue`, `mokly-css`, `mokly-graph`, `mokly-render`, and `mokly-sidecar`. The only Mokly crate that a `mkc-` crate names is `mokly-content-types`, which depends on none of them.
    - On 2026-11-29, CI run https://github.com/mokly-ai/mokly/actions/runs/46309231705, a push run of `main` at commit `2b6c0933b`, failed the same test. The job was attempt 1 of "Workspace checks (Rust)", job 141491832499, and nobody reran it.
    - It had the same panic at `harness.rs:227:5` and the same four responses. Its request ID was `180875fa-3cae-4abb-935c-40eb188eabc1`.
    - The tests that ended just before it were mostly `mkc-store-pg` `build_pg_tests` and `mkc-publications` tests, which use Postgres in their own schemas.
    - The failed tests ran 2.171 s and 1.835 s, and each stopped at the fourth request. In the passed rerun of 2026-12-01, the whole test ran 1.256 s. The runs used different machines, so the difference only suggests a delay before the 500.
    - The job logs hold no API log line, so the database error behind each 500 is unknown.
  - The suspected source, not confirmed: the transaction of the fourth request conflicts with the worker loops of the API.
    - Between the second and the fourth request, the build claim loop can claim and start the `topic` build. The claim, the step write, and the log write update the build row that the supersede also updates.
    - The claim and the step write also bump the `build_checks` row that the supersede bumps. The check delivery loop updates that row too.
    - Each such conflict gives a serialization failure, which the store retries. After the eighth failure, the store returns the error, and the API answers 500. The 565 to 1,130 ms of delays fit the extra time of the failed runs.
    - Another chain also fits: a conflict error that the store does not retry, such as a deadlock. Postgres reports a deadlock after its `deadlock_timeout`, 1 s by default, and the repository sets no other value.
    - The first read of the lock order found no cycle. The supersede, the claim, and the step write lock the build row before its `build_checks` row, and the claim skips a locked build. A later run found a deadlock with log append, as the related item below records.
    - Each check delivery transaction changes only one `build_checks` row.
- **Problem:** The fourth request of the test sometimes gets 500 `internal-error` instead of 201. It failed on a pull request and on `main` within three days. A separate run recorded a deadlock with log append. The CI logs for these failures give no database error, so their cause remains open.
- **Impact if no action:** The job "Workspace checks (Rust)" fails now and then on pull requests and on `main`, and each failure costs a rerun. If a write conflict is the source, a real supersede can also fail, because a running build writes its log without a pause.
- **Root question:** How does this test check the supersede on every run without a hidden product defect?
- **Options:**
  - **A.** Install a `tracing` subscriber with the test writer in the GitHub harness, so that a failed test prints the API log line with its source chain. Then wait for the next failure, and apply B, D, or E to the source that it names. This only adds evidence. Effort: Small.
  - **B.** When the evidence names a race with worker loops that this test does not need, start this test with 0 build slots and a `check_delivery` pause longer than the test. These are the test settings of the Background, so B needs no product change. Keep every assertion. If the source is a product defect, B hides it here. Effort: Small.
  - **C.** Add the subscriber of A. Then run the test 1,000 times, while a second shell runs `cargo nextest run -p mkc-publications -p mkc-store-pg` in a loop, as those Postgres tests ran beside the failures. Then apply B, D, or E to the named source. Effort: Medium.
    - The command for one run is `MKC_TEST_DATABASE_URL=postgres://postgres:postgres@localhost/mkc_test cargo nextest run -p mkc-api --test github_tests -E 'test(=github::build_api::request_tests::request_refusals_cover_unavailable_plan_duplicates_and_pull_eligibility)'`.
    - Set `MKC_TEST_DATABASE_URL`, because without it or `CI` an unreachable Postgres makes the test skip and pass, in `crates/mkc-test-pg/src/scratch_schema.rs:29-41`. Count a run only when nextest reports one passed test.
    - This item records two CI failures. The 1,000 runs can also pass. Then the subscriber stays, and the next failure names the source.
  - **D.** When the evidence names a product defect, add a test that fails on it, then fix the request path or the store. An example is a supersede that cannot win against the claim of the same build. D changes the path of every build request, so it needs a new review of its locks and of the retry budget. Effort: Medium.
  - **E.** Make the settings of B the default of the GitHub harness, and let each test that needs claims or check deliveries ask for the current values. A test that needs a loop and does not ask for it then waits for work that never comes, so each such test needs an edit. If the source is a product defect, E hides it in every request test. Effort: Medium.
- **Left out:**
  - A retry or a sleep in the test, or a longer limit: the flaky-test rule of the `testing` skill forbids each, and each hides the conflict.
  - A larger retry budget in the store: it makes the failure rarer but not impossible, and it changes every store transaction of the product.
  - Production pauses for every GitHub test: two tests that PR #556 made fast would take about 25 s each again, and B and E change only the tests that do not need the loops.
  - A new product setting that gives the server no build worker and no check worker: B reaches the same result with test settings only. `ConfiguredApplicationFactory`, at `crates/mkc-api/src/application.rs:71-82`, has no such field. `crates/mkc-api/src/github_composition.rs:87-106` always creates the check worker. Without a worker, the build loop waits for shutdown at `crates/mkc-api/src/build_runtime.rs:28-30`, and the check loop waits at `crates/mkc-api/src/check_runtime.rs:67-69`.
  - A test without the supersede request: it drops the check of a requirement that stays, the supersede of an active build by a newer head.
  - No change: the gate keeps failing now and then.
- **Wider fix:** E, when the evidence names a race with loops that a test does not use, because then no request test races such a loop. When the evidence names a product defect, D is the class fix, because E would hide that defect in every request test.
- **Previous examples:** PR #528, commit `11de432c2`, kept the production pauses because 20 ms made build tests fail with "could not serialize access due to concurrent update". PR #556, commit `1578b776f`, fixed the conflicts of the harness transactions and set the 20 ms pauses.
- **Related:**
  - `plans/follow-ups/supersession-lock-order-test-flakes.md`: the supersession lock-order test failed once under load, and its option B can change the lock order of supersession that this item asks about.
  - `plans/follow-ups/api-worker-pause-wiring-untested.md`: the same harness pause lines. B and E rely on the pause wiring that that item says no test proves. They must keep the 20 ms pauses of the two tests that that item names. Neither item waits for the other.
  - `plans/follow-ups/transaction-callbacks-keep-outer-state.md`: the same claim callback, which a store retry runs again. A fix under D that changes the claim must keep its resets. Neither item waits for the other.
  - [Claims, leases and retries](../../docs/protocol/cloud/cloud-build-lifecycle.md#claims-leases-and-retries) and [Worker stop and takeover](../../docs/protocol/cloud/cloud-build-lifecycle.md#worker-stop-and-takeover): a fix under D must preserve the limit of two running builds and the requeue of attempts that a clean stop drops before takeover.
  - [build-supersession-deadlocks-with-log-append.md](./build-supersession-deadlocks-with-log-append.md): a separate failure of the same test with a recorded Postgres deadlock. The two CI failures above did not record the database error.
  - [superseding-build-request-can-answer-500.md](./superseding-build-request-can-answer-500.md): two more CI failures of the same assertion, also without the database error.
  - [build-shutdown-loses-stop-work-at-exit.md](./build-shutdown-loses-stop-work-at-exit.md): its option D changes the lifetime of the same build claim loop. A change under D here must keep its stop behaviour.
  - `plans/follow-ups/build-warning-lost-when-attempt-task-stops.md`: the same build claim loop in `crates/mkc-api/src/build_runtime.rs`, with a different cause and fix. Neither item waits for the other.
  - `plans/follow-ups/api-worker-loops-keep-their-own-cycle.md`: the same worker pauses. Its option A moves the GitHub delivery, billing delivery, seat and check loops onto the shared polling loop `PollingLoop`, and it must keep each production pause and the 20 ms test pauses. Neither item waits for the other.
  - `plans/follow-ups/serving-seat-worker-overage-untested.md`: its option A makes the fixed 60-second seat pause of `crates/mkc-api/src/billing_runtime.rs:84` a setting, and one billing test shortens it. Short worker pauses are the race that this item suspects, so only that test may set the short pause. Neither item waits for the other.
- **Recommendation:** C. The flaky-test rule asks for a reproduction by repetition and for pass counts before and after a fix, and C builds that loop now.
- **Action:** ask the user, because the choice between B, D, and E depends on the error behind these CI failures. The separate deadlock gives one candidate.
