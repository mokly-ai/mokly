# Build Takeover On Worker Stop

Status: Active. On branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

A Mokly Cloud deploy restarts every running cloud build from checkout. The
build worker runs inside the `mkc-api` pods. A deploy stops those pods. The
process exits at once on `SIGINT`, so every running attempt loses its worker.
Its lease expires, another pod ends the attempt as an infrastructure failure,
and the build starts again after 60 seconds. On 2026-11-30, Conductive build
`01a22d07-d4a7-717e-a735-5fe9b2b9c043` lost about 20 minutes this way during
Deploy run 46448477237. A new pod finds the build within about three minutes,
but it cannot continue the old attempt. The runner destroys the sandbox, and
the E2B adapter kills the build process when its stream closes.

This change lets another pod take over a running attempt. The attempt keeps
its sandbox and its running publish process. The new pod resumes reading the output of
that process and finishes the attempt. A stopping pod hands off its attempts at
once, so a deploy stays fast. The same path covers crashes, out-of-memory
kills, autoscaler scale-down and node upgrades, while the sandbox lives.

A build that loses its sandbox follows the usual retry rules. A clean stop
requeues a run before takeover without charging an attempt, as Decision 3
records.

Contract owners:

- [Cloud build records and leases](../docs/protocol/cloud/cloud-build-lifecycle.md).
- [Cloud build runner](../docs/protocol/cloud/cloud-build-runner.md),
  [cloud build sandbox](../docs/protocol/cloud/cloud-build-sandbox.md) and
  [cloud build takeover](../docs/protocol/cloud/cloud-build-takeover.md).
- [Deploy runbook](../docs/ops/deploy.md) and
  [build template runbook](../docs/ops/build-template.md), for the API
  restart notes.
- The [store README](../crates/mkc-store-pg/README.md) and the
  [publications README](../crates/mkc-publications/README.md).

## Decisions

### 1. Keep running builds alive through a deploy

Decided 2026-12-01: **E**, takeover. Cal chose it in the Conductive session
of this workspace.

- **A.** Drain: the stopping pod finishes its builds before it exits, with a
  grace period of about 35 minutes. Rejected: it covers only deploys and
  scale-down, old-version pods run for up to 35 minutes after each deploy,
  and GKE Autopilot cuts the grace period to 10 minutes on node upgrades.
- **B.** A separate build-worker Deployment. Rejected: each push still
  replaces its image, so it still needs a drain or a separate release track.
- **C.** Accept the retry. Rejected: Cal chose to fix it.
- **D.** Requeue without counting the attempt. Rejected as the fix: the work
  is still lost. The follow-up item keeps it.
- **E.** Takeover. Chosen: it keeps the work for every way a pod stops while
  the sandbox lives, and deploys stay fast.
- Left out: hold deploys while builds run, which blocks deploys for hours,
  and caching partial work, which cannot save the render time.

The drain decisions about the grace period and about what a draining pod
serves no longer apply. The grace period stays at 30 seconds.

### 2. Choose which steps a takeover continues

Decided 2026-12-01: **A**, keep only the publish step. Cal chose it in the
Conductive session of this workspace. A pod that stops before `publish`
loses the attempt, which retries as today. The options check of 2026-12-01
added D, E and F and changed the wider fix from C to F. Its summary is in
`.context/build-takeover-on-worker-stop/options-check.md`.

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-build-sandbox/src/session.rs:27-35`.
- **Background:** An attempt runs three steps. `checkout` runs several short
  git commands. `install` probes the lockfiles and runs one install command.
  `publish` runs one `mokly` process, which renders the
  catalogue and uploads it. The worker passes the upload token only to the
  publish process, and the database stores only a hash of that token.
- **Problem:** A takeover before `publish` must know which commands ran, and
  it needs an upload token for the publish step that follows. A takeover
  during `publish` needs neither.
- **Impact if no action:** The plan cannot fix the scope of the runner and
  store changes.
- **Root question:** What may a worker stop cost a build before its publish
  process starts?
- **Options:** Each grade counts only the work that the option adds to the
  publish takeover of the Design.
  - **A.** Keep only the publish step. A pod that stops before `publish`
    loses the attempt. It retries as today and counts as one of five
    attempts. Effort: Small.
  - **D.** A, and a stopping pod requeues each of its attempts that has not
    reached `publish` at once, without a count. A crash still counts. This
    closes `plans/follow-ups/build-shutdown-counts-lost-attempts.md`. It
    changes the counting rule of the lifecycle doc. Effort: Medium.
  - **B.** Keep the install command and the publish step. The runner records
    a checkpoint after each command. A takeover replaces the hash of the
    unused upload grant under the lease fence. Effort: Large.
  - **C.** Keep every step. Each command resumes from a checkpoint, and each
    checkout command becomes safe to run twice. Effort: Large.
  - **E.** Run checkout and install again in the same sandbox and attempt.
    The git objects and the package cache stay, so the second run is fast.
    Checkout must become safe to run twice. A late second run can end
    `timed-out`, which is final. Effort: Large.
  - **F.** One driver program in the sandbox runs every step and records each
    exit status and its output in files. A takeover reconnects to this one
    process at any point. The step logic moves from the runner into the
    driver, with a new test harness. Effort: Large.
- **Left out:** A stopping pod that finishes its steps before `publish`. It
  needs a grace period above 30 seconds, which brings back the costs for
  which Decision 1 rejected the drain.
- **Wider fix:** F, because a new or changed command needs no resume work.
- **Previous examples:** `plans/follow-ups/build-shutdown-counts-lost-attempts.md`.
- **Recommendation:** A. Guess, not measured: the publish step holds most of
  the 15 to 30 minutes of a large catalogue, so B, C, E and F take days to
  save minutes. D is the next best: for about one more day, a clean deploy
  no longer costs an attempt. Milestone 1 checks the guess against the step
  times of recent builds.
- **Action:** decided, apply A.

### 3. Requeue the attempts that a clean stop drops

Decided 2026-12-02: **F**, from finding 13 of the round 2 review. Cal chose
it in the Conductive session of this workspace. It changes the count rule of
Decision 2 for clean stops: a stopping pod puts each attempt that it drops
before the takeover point back in the queue at once, and that attempt does
not count as one of the five. A crash still counts.

- **A.** Recheck the stop signal as the last step of the claim, and keep the
  count. Rejected: a gap stays before the commit, and each deploy still
  costs an attempt.
- **E.** A, and release the lease at once when a stopping pod drops an
  attempt. Rejected: the attempt still counts.
- **F.** Requeue each dropped attempt before the takeover point without a
  count, also an attempt that a claim started after the stop. Chosen: a
  deploy is Mokly's own action, and it closes the claim race at every
  moment of the stop.
- Left out: a drain before exit, which Decision 1 rejected, and a
  cancellable claim, which cannot stop a commit in progress.

## Design

Each item below is my design call of 2026-12-01. The options check of the
same day found the gaps that the items marked "check" close.

- **Takeover point.** A takeover is possible when the attempt has a sandbox
  provider reference and launch intent recorded under its live lease. A
  nullable column holds the reference, because a new pod cannot find the
  one-shot sandbox by its create request (check).
- **Publish runs under a supervisor.** The runner writes a small Node
  supervisor into the sandbox. A short `run_process` call starts it as a
  launcher, which starts the supervisor with `detached: true` and its stdio
  on `/dev/null`, then exits. The supervisor runs the publish command with
  its exact argv, so no step uses a shell. It writes stdout, stderr, a
  heartbeat and the exit status to files in a directory named for the
  attempt operation ID. A live check on 2026-12-01 showed that such a
  process outlives its starting command and a crash of the client.
- **The runner polls the files.** The runner reads new bytes of each output
  file with `read_file` at the last offset, about once a second, and reads
  the exit file. The first pod and a pod that takes over use the same loop.
  A heartbeat that stops for 60 seconds without an exit file is an
  infrastructure outcome. The output limit is checked against the file
  offsets. This replaces the streaming publish process, so no sandbox
  library change is needed (my call, 2026-12-01, after the live check).
- **Log offsets.** The build row records, for each publish stream, the file
  offset up to which the log holds its output. Each chunk append updates it
  under the operation ID fence. A pod that takes over reads on from that
  offset, so a takeover neither repeats nor drops lines (check). The offset
  counts only bytes that left the redaction buffer. The log keeps its
  operation ID fence and gets no lease fence, so the last lines of an
  attempt that another pod ended still land (check).
- **Redaction without the raw tokens.** A pod that takes over has neither
  token value. The runner also redacts by token format: the `mkb_` upload
  token and the GitHub installation token (check).
- **Uploads follow the attempt, not the worker.** An upload needs a running
  build, the grant's attempt and a deadline in the future. It no longer
  needs a live lease. Without this, the publish process gets a 401 between
  the hand-off and the takeover (check).
- **A stopping pod hands off.** On `SIGINT` or `SIGTERM`, the API stops
  claiming builds. For each attempt in `publish`, it stops polling, keeps
  the sandbox, and sets the lease expiry to the current time. For each
  other attempt, it requeues the attempt without a count (Decision 3). Then
  it exits. HTTP stops as it does today.
- **A lost lease detaches only for a takeover.** When renewal fails, the
  worker reads the row. When the row still runs the same attempt, it stops
  polling and keeps the sandbox. After a cancel, a
  supersession or a finish, it kills and destroys as today (check).
- **Claim takes over.** An expired running row at its takeover point gets a
  new lease token on the same attempt. The attempt, its operation ID, its
  deadline and its upload grant stay. The pod resumes the poll loop outside
  the transaction. When the sandbox is gone or the supervisor's heartbeat
  goes stale, the pod finalizes the attempt as an infrastructure failure, as
  recovery does today. A record still missing when the record window ends
  gives the deadline outcome, as the poll table of the takeover page says
  (round 3 review, 2026-12-01). A row before its takeover point is recovered
  as today.
- **Capacity counts every running row.** The workspace limit of two counts
  `running` rows, not only rows with live leases, so a takeover never passes
  the limit. The options check found this sound.
- **Renewal errors.** A renewal that fails with an error is a missed
  renewal. When the lease expires first, the worker acts as on a lost
  lease. When it cannot read the build, it detaches a run at its takeover
  point and drops every other run. A short database error then costs
  nothing.
- **One writer per log range.** A publish chunk append succeeds only when
  the chunk starts at the recorded stream offset. A worker that loses this
  check detaches when it lost the lease, and otherwise reads on from the
  recorded offset. So an old worker that missed its renewals cannot repeat
  lines.
- **Budgets.** The deadline stays absolute across a takeover. Publish has no
  idle budget. The supervisor measures the remaining budget and records an
  exit or a timeout. The worker allows 30 seconds past the deadline for the
  record and a 30-second grace for final log delivery (round 2 review,
  2026-12-01).

## Milestone 1: Check the E2B behaviour

Depends on: none

This milestone changes no product code. It checks the two facts that the
takeover needs, with a throwaway program under `.context/`. If either fact
fails, stop and ask Cal, because Decision 1 then falls back to A.

- [x] Check that a persistent E2B process keeps running after its client
      connection closes without a kill. It does, also after a client
      `SIGKILL`.
- [x] Check what a reconnect returns: only new output. Output written while
      no client is connected is lost.
- [x] Check what envd keeps of the exit status while no client is
      connected: nothing. A connect to a process that ended returns not
      found. So the supervisor files are required.
- [x] Check the guess of Decision 2. The Conductive check run 141952245802
      ended at the time limit in `publish`. Step times from the build log
      need production database access, which this milestone did not use.
- [x] Check that a process started with `setsid` from a short command
      outlives that command and a client crash. It does, so the runner can
      start the supervisor with the existing `run_process`.
- [x] Save the evidence under `.context/build-takeover-on-worker-stop/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [x] Update `docs/protocol/cloud/cloud-build-lifecycle.md`: the hand-off on
      shutdown, the takeover claim, the capacity count, the detach on lease
      loss and the log offsets. Record Decision 1 and Decision 2 with dates.
- [x] Update `docs/protocol/cloud/publication-ingest.md` and
      `docs/protocol/cloud/publication-ingest-lifecycle.md` where they state
      that an upload needs a live lease.
- [x] Update `docs/protocol/cloud/cloud-build-runner.md` and
      `docs/protocol/cloud/cloud-build-sandbox.md`: the supervised publish
      process, its files, the poll loop and the resume.
- [x] Update `docs/ops/deploy.md` and `docs/ops/build-template.md` where they
      say that an API restart or a disable loses running builds.

## Milestone 3: Supervised publish

Depends on: 2

The first run uses the supervisor and the poll loop. No takeover yet.

- [x] Write the Node supervisor and its launcher in `mkc-build-sandbox`.
- [x] Start the publish step through the launcher, and poll the output, the
      heartbeat and the exit files. Keep the publish outcomes, the CLI error
      mapping and the output limit.
- [x] Add the stream offset of each publish chunk to `BuildLogChunk`, and
      report the sandbox provider reference through the sink.
- [x] Redact the upload token and the installation token by format too.
- [x] Add the runner tests through the capability mocks.
- [x] Update `crates/mkc-build-sandbox/README.md` and
      `crates/mkc-build-interface/README.md` for the supervisor, the poll
      loop, the chunk offset and the redaction by format.

## Milestone 4: Store

Depends on: 3

- [x] Add a migration under `crates/mkc-db/migrations` for the sandbox
      provider column and the two publish stream offsets. Its `down.sql`
      reverses its `up.sql`.
- [x] Add the queries: record the sandbox, release a lease, and take over
      an expired attempt. Change the capacity count to every `running` row.
- [x] Remove the live-lease condition from upload authorization and grant
      consumption.
- [x] Record the stream offset with each publish chunk append. Append a
      publish chunk only when it starts at the recorded offset.
- [x] Add the database tests for each query and each fence.
- [x] Update `crates/mkc-store-pg/README.md` and
      `crates/mkc-store-interface/README.md` for the capacity count, the
      grant consumption without a live lease and the takeover query.

## Milestone 5: Runner resume

Depends on: 3

- [x] Add a runner entry that resumes the poll loop in an existing sandbox
      from given stream offsets, and returns the same outcomes.
- [x] Stop polling without a kill or a destroy on a hand-off or a takeover
      loss. Kill and destroy as today in every other case.
- [x] Add the runner tests through the capability mocks.

## Milestone 6: Worker and shutdown

Depends on: 4, 5

- [x] Record the sandbox from the worker sink.
- [x] Take over in the claim path, and resume in the execution path.
- [x] On lease loss, read the row. Detach only when it still runs the same
      attempt. Otherwise kill and destroy as today.
- [x] Listen for `SIGINT` and `SIGTERM`. On a signal, stop claims, hand off
      each running attempt, and let HTTP stop.
- [x] Treat a renewal error as a missed renewal, as the design says.
- [x] Add the worker and API tests for the takeover, the hand-off and the
      fallback to an infrastructure failure.
- [x] Update `crates/mkc-publications/README.md` and
      `crates/mkc-api/README.md` for the takeover and the hand-off.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

The merge with `main` is recorded in
`.context/build-takeover-on-worker-stop/merge-resolution.md`.

- [x] Run a live takeover smoke on the production build template: the real
      supervisor asset survives a killed first client, and a second client
      reads every line once from the saved offsets and gets the exit code.
      The worker and database path of the takeover is covered by the
      Postgres tests in `crates/mkc-publications/tests/builds/finalization/`.
      A two-API smoke with a real repository needs the GitHub App and is not
      run. Evidence is under `.context/build-takeover-on-worker-stop/`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      Every suite of `cargo xtask check` passed at `ab129102b`, run one
      suite at a time because of the disk limit of the workspace computer.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [x] Apply Decision 3: a clean stop requeues each attempt that it drops
      before the takeover point without a count, also an attempt that a
      claim started after the stop. Update the lifecycle page and the
      deploy runbook, and delete
      `plans/follow-ups/build-shutdown-counts-lost-attempts.md`.
- [x] Review the Decision 3 change once. Record each finding as a
      follow-up item, as Cal asked on 2026-12-02.
- [x] Run the complete gate again on the Decision 3 change. Every suite
      passed at `094497806`, after the merge with `main` at `0af02ed9a`. The
      merge resolutions are in
      `.context/build-takeover-on-worker-stop/merge2-resolutions.md`.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Watch the second main-preview deploy after the merge that replaces the
      API pods during a running build. The first deploy stops old pods,
      which do not hand off. Check that the build finishes in the same attempt.
