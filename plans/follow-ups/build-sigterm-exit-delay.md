# Build exits late after SIGTERM

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from the branch `conductor/rust-rebuild-59-performance-follow-ups`, which changed the large benchmark harness but not the build's signal handling.
- **Location:** `crates/mokly-static/src/fingerprint.rs:90-91` and `:139-140`, the two `output.input-read` spans, the read checks of `CancellableTree` at `crates/mokly-cli/src/cancelled_work.rs:90-127`, `CatalogueBuild::checkpoint` at `crates/mokly-cli/src/build.rs:210-216`, and `stopChild` at `scripts/large/lifetime.ts:53-67`.
- **Reason:** The delay showed once, with the debug binary, during a harness run. Nobody reproduced it with the release binary.

- **Source:** Implementation.
- **Category:** Product bug.
- **Terms:**
  - **Large benchmark harness:** the opt-in scripts under `scripts/large/`,
    which run `mokly build` on the generated large fixture and stop it with
    SIGTERM, then SIGKILL 10 seconds later.
  - **Output reservation:** the lock directory
    `.mokly-export-reservations/locks/{output}` that a build holds while it
    writes its output. A build that a signal kills cannot remove it.
- **Background:**
  - On 2026-10-28, the harness ran
    `mokly build --debug-timings --strict --base {baseline}` on the default
    large React fixture, with the debug binary that `npm run build`
    installs. The fixture had 1,620 routes and 5,850 documents.
  - The harness sent SIGTERM at its 300-second deadline. The build's last
    timing line ended at 295,979 ms, in the `output.input-read` span.
  - The build did not exit within the next 10 seconds, so the harness sent
    SIGKILL. The harness reported `Fixture command exited with SIGKILL`.
  - The killed build left `.mokly-export-reservations/locks/mokly-static` in
    the fixture. Every later build of that fixture then failed with
    `[mokly/export-invalid] Output is reserved.` until the lock was removed
    by hand.
  - An `output.input-read` span covers one read of the captured source tree,
    at `crates/mokly-static/src/fingerprint.rs:90-91` and `:139-140`. Head
    preparation, rendering, and the comparison all read through that tree,
    so the span does not show which step ran on.
  - Each such read that the source snapshot has not cached checks
    cancellation before it starts, because the build reads through
    `CancellableTree` (`crates/mokly-cli/src/static_runtime.rs:65-68`,
    `crates/mokly-cli/src/cancelled_work.rs:90-127`). Each stream also
    checks at each chunk (`crates/mokly-cli/src/cancelled_stream.rs:21-52`).
    `CancellableTree` has had these checks since commit `d935e6a66` of
    2026-10-25, before the run.
  - `CatalogueBuild::checkpoint`, at `crates/mokly-cli/src/build.rs:210-216`,
    checks cancellation between the build phases.
  - The first interrupt also starts the shutdown of the sidecar pool, at
    `crates/mokly-cli/src/interrupts.rs:104-116`. The shutdown cancels the
    work, allows a two-second exit grace, and then kills the survivors
    (`crates/mokly-sidecar/src/pool.rs:58-59`).
  - A cancelled build that settles removes its stage and its reservation,
    through `Transaction::abandon` at
    `crates/mokly-static/src/transaction.rs:254-256`. A killed build runs no
    code, so it keeps its reservation until an explicit recovery, as
    `docs/protocol/mokly-export-safety.md:51-53` requires.
- **Problem:** A build can take more than 10 seconds to stop after SIGTERM. A
  second signal then kills it and leaves its output reservation behind.
- **Impact if no action:** A tool or a person that stops a build with a
  short grace period can leave a reservation that blocks every later build
  until a manual recovery.
- **Root question:** How does a build stop within a short grace period at
  any phase?
- **Options:**
  - **A.** Reproduce with the release binary first: run the build on the
    large React fixture, send SIGTERM during `output.input-read`, and time
    the exit. Keep `--debug-timings`, so that a span start with no end names
    the work that ran on. Close the item when the release binary exits within
    10 seconds. Cost: one run of the large fixture, and a delay that depends
    on timing may not show again. Effort: Small.
  - **B.** Add a cancellation check before the work that the reproduction of
    A names. Each uncached source read already checks cancellation, so the
    check goes into that work, not into the reads. Cost: it needs A first,
    because the recorded run does not name the work. Effort: Small.
- **Left out:**
  - A longer grace period in the harness. It hides a slow stop and does not
    help other callers.
  - A release of the output reservation in the cancellation path of every
    phase, the former option C. A cancelled build that settles already
    removes its reservation, and a killed build runs no code, so it does not
    help the recorded case.
  - A cleanup of the stage and the reservation before the forced exit of a
    second signal. SIGKILL skips any cleanup, so it does not help the
    recorded case. The forced exit also exits at once, under
    `docs/protocol/mokly-terminal-errors.md:70-72`.
  - A later build that takes over a reservation whose owner process no
    longer runs. It does not make the build stop sooner, so it fails the root
    question. It also changes the rule that an abandoned reservation is never
    silently stolen, at `docs/protocol/mokly-export-safety.md:52-53`.
  - Only two options stay, because each other approach fails the root
    question or is already in force.
- **Wider fix:** None. Each uncached source read and each build phase
  already check cancellation, and the work that ran on is not known. Queued
  jobs and graph preparation passes that run on after a stop signal have
  their own items, `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`
  and `plans/follow-ups/preparation-passes-skip-cancel-check.md`.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: the same class, queued build work that continues after a stop signal. It is one possible cause of the late exit here.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: the same interrupt rule.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same class of cause, build work that continues after a stop signal. There, two passes of graph preparation run on after the first interrupt. Neither item waits for the other.
  - `plans/follow-ups/output-reservation-before-storybook-roots.md`: the same output reservation, in `crates/mokly-static/src/reservation.rs`. That item moves the root check before the build reserves the output. Neither item waits for the other.
- **Recommendation:** A, then B when the release binary also exits late.
  The delay was seen only with the debug binary.
- **Action:** fix after merge, apply A, because the delay has no release
  reproduction and the branch that found it does not touch the build.
