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
its sandbox and its running publish process. The new pod reconnects to the
process and finishes the attempt. A stopping pod hands off its attempts at
once, so a deploy stays fast. The same path covers crashes, out-of-memory
kills, autoscaler scale-down and node upgrades, while the sandbox lives.

This change does not cover a lost sandbox. That build retries as today. It
does not make a retry free of the five-attempt limit:
`plans/follow-ups/build-shutdown-counts-lost-attempts.md` stays open for that.

Contract owners:

- [Cloud build records and leases](../docs/protocol/cloud/cloud-build-lifecycle.md).
- [Cloud build runner](../docs/protocol/cloud/cloud-build-runner.md) and
  [cloud build sandbox](../docs/protocol/cloud/cloud-build-sandbox.md).
- [Deploy runbook](../docs/ops/deploy.md) and
  [build template runbook](../docs/ops/build-template.md), for the API
  restart notes.
- The [store README](../crates/mkc-store-pg/README.md) and the
  [publications README](../crates/mkc-publications/README.md).
- `futex-ai/sandbox`: its `docs/e2b-adapter.md` and its process capability.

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
  git commands. `install` enables swap, probes the lockfiles, and runs one
  install command. `publish` runs one `mokly` process, which renders the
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
    checkout and swap command becomes safe to run twice. Effort: Large.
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

## Design

Each item below is my design call of 2026-12-01. The options check of the
same day found the gaps that the items marked "check" close.

- **Takeover point.** A takeover is possible when the row records the
  `publish` step and a sandbox provider reference. A new nullable column
  holds that reference, because a new pod cannot find the one-shot sandbox
  by its create request (check).
- **Publish runs under a supervisor.** The runner writes a small Node
  supervisor into the sandbox and starts it as a persistent E2B process,
  tagged with the attempt operation ID. A tag is known before the start and
  is never reused, unlike a process ID (check). The supervisor runs the
  publish command with its exact argv, so no step uses a shell. It writes
  stdout, stderr and the exit status to files. A pod that reconnects reads
  the output that it missed and the exit status from those files (check).
- **Log offsets.** Each log chunk carries the byte offset of its stream in
  the supervisor files. The store ignores a chunk whose range it already
  holds, so a takeover neither repeats nor drops lines (check). The log
  keeps its operation ID fence and gets no lease fence, so the last lines
  of an attempt that another pod ended still land (check).
- **Redaction without the raw tokens.** A pod that takes over has neither
  token value. The runner also redacts by token format: the `mkb_` upload
  token and the GitHub installation token (check).
- **Uploads follow the attempt, not the worker.** An upload needs a running
  build, the grant's attempt and a deadline in the future. It no longer
  needs a live lease. Without this, the publish process gets a 401 between
  the hand-off and the takeover (check).
- **A stopping pod hands off.** On `SIGINT` or `SIGTERM`, the API stops
  claiming builds. For each attempt in `publish`, it closes the stream
  without a kill and sets the lease expiry to the current time. For each
  other attempt, it ends the stream with the usual kill (check). Then it
  exits. HTTP stops as it does today.
- **A lost lease detaches only for a takeover.** When renewal fails, the
  worker reads the row. When the row still runs the same attempt, it closes
  the stream without a kill and keeps the sandbox. After a cancel, a
  supersession or a finish, it kills and destroys as today (check).
- **Claim takes over.** An expired running row at its takeover point gets a
  new lease token on the same attempt. The attempt, its operation ID, its
  deadline and its upload grant stay. The pod reconnects outside the
  transaction. When the sandbox or the supervisor is gone, the pod
  finalizes the attempt as an infrastructure failure, as recovery does
  today. A row before its takeover point is recovered as today.
- **Capacity counts every running row.** The workspace limit of two counts
  `running` rows, not only rows with live leases, so a takeover never passes
  the limit. The options check found this sound.
- **Budgets.** The deadline stays absolute across a takeover. Publish has no
  idle budget. A takeover after the deadline ends the attempt `timed-out`.
- **Sandbox library.** `futex-ai/sandbox` gets a tagged persistent stream
  start, a reconnect by tag with output streaming, and a close without a
  kill. That change has its own workspace and pull request.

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
- [x] Save the evidence under `.context/build-takeover-on-worker-stop/`.

## Milestone 2: Documentation and protocol

Depends on: 1

- [ ] Update `docs/protocol/cloud/cloud-build-lifecycle.md`: the hand-off on
      shutdown, the takeover claim, the capacity count, the detach on lease
      loss and the log offsets. Record Decision 1 and Decision 2 with dates.
- [ ] Update `docs/protocol/cloud/publication-ingest.md` and
      `docs/protocol/cloud/publication-ingest-lifecycle.md` where they state
      that an upload needs a live lease.
- [ ] Update `docs/protocol/cloud/cloud-build-runner.md` and
      `docs/protocol/cloud/cloud-build-sandbox.md`: the detached publish
      process, its output files and the reconnect.
- [ ] Update `docs/ops/deploy.md` and `docs/ops/build-template.md` where they
      say that an API restart or a disable loses running builds.

## Milestone 3: Sandbox library

Depends on: 1

- [ ] Add the tagged persistent stream start, the reconnect by tag and the
      close without a kill to `sandbox-interface` and `sandbox-e2b`, with
      tests and `docs/e2b-adapter.md`. Branch: to be created in a nested
      workspace for `futex-ai/sandbox`.
- [ ] Merge that pull request and record its commit.

## Milestone 4: Store

Depends on: 2

- [ ] Add a migration under `crates/mkc-db/migrations` for the sandbox
      provider column and the log chunk stream offsets. Its `down.sql`
      reverses its `up.sql`.
- [ ] Add the queries: record the sandbox, release a lease, and take over
      an expired attempt. Change the capacity count to every `running` row.
- [ ] Remove the live-lease condition from upload authorization and grant
      consumption.
- [ ] Make log chunk appends skip a stream range that the store holds.
- [ ] Add the database tests for each query and each fence.

## Milestone 5: Runner

Depends on: 3

- [ ] Update the `sandbox-interface` and `sandbox-e2b` pins in `Cargo.toml`.
- [ ] Write the Node supervisor and start the publish process under it,
      tagged with the attempt operation ID. Report the sandbox to the sink.
- [ ] Send the stream offset with each log chunk.
- [ ] Redact the upload token and the installation token by format too.
- [ ] Add a runner entry that reconnects to the supervisor of an existing
      sandbox, reads the missed output and the exit status, and returns the
      same outcomes.
- [ ] Close the stream without a kill on a hand-off or a takeover loss. Kill
      as today in every other case.
- [ ] Add the runner tests through the capability mocks.

## Milestone 6: Worker and shutdown

Depends on: 4, 5

- [ ] Record the sandbox from the worker sink.
- [ ] Take over in the claim path, and reconnect in the execution path.
- [ ] On lease loss, read the row. Detach only when it still runs the same
      attempt. Otherwise kill and destroy as today.
- [ ] Listen for `SIGINT` and `SIGTERM`. On a signal, stop claims, hand off
      each running attempt, and let HTTP stop.
- [ ] Add the worker and API tests for the takeover, the hand-off and the
      fallback to an infrastructure failure.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run a local takeover smoke with `npm run dev:cloud` and an E2B key:
      start two API processes, stop one during publish, and check that the
      other finishes the attempt. Save the evidence under `.context/`.
- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] Watch the first main-preview deploy that replaces the API pods during
      a running build. Check that the build finishes in the same attempt.
