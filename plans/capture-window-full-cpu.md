# Captures at full CPU

Status: Active. On branch `calummoore/conductive-captures-at-full-cpu-75ve`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. The performance orchestrator answered decisions 1 and 2 on 2026-12-02.

`mokly build` and `mokly publish` with Changes render every view of the head
and of the base once in a capture, before the comparison and the output. On
Conductive pull request #709, with 6,868 views on each side and 4 vCPU, the two
captures keep the CPUs only 59 to 83% busy, with about 1.85 renders in flight
on 4 sidecars, and a build starts about 105 sidecars. This plan keeps each
capture window sliding when its capture bound is full, gives the base early
renders their own threads, reads the captured stylesheets in parallel, and
stops restarting healthy sidecars in `build` and `publish`. It does not change
the 256 MiB capture bound, the comparison engine, the snapshot capture, or the
render store. Measurements: `.context/captures-full-cpu/ledger.md`. Options
check: `.context/captures-full-cpu/options-check-1.md`.

Contract owners:

- [Base and head capture](../docs/protocol/mokly-comparison-capture.md), for
  the capture window and the kept views.
- [Base preparation](../docs/protocol/mokly-base-preparation.md#shared-render-runtime),
  for early renders. No change.
- [Sidecar memory](../docs/protocol/mokly-sidecar-memory.md#sampling-and-recycling)
  and the [sidecar lifecycle](../docs/protocol/mokly-sidecar.md#lifecycle), for
  the restart rule.
- The READMEs of `mokly-graph`, `mokly-compare`, `mokly-cli`, and
  `mokly-sidecar`.

## Measured split

Main at 41d89192c, release core, a 4 vCPU workspace machine with about
6.4 GiB available:

- Untimed build 1,155 s. Timed build 1,243 s: head capture 135.8 s, base
  capture 129.6 s, compare views 295.8 s, output 645 s. Sidecar spawns: 16 in
  the head capture, 17 in the base capture, 15 in compare views, 56 in output.
- Each capture keeps 1,035 views before its bound fills. The usage metadata
  makes each view's charge about five times its compressed payload. After that,
  each completed view that waits for an earlier route keeps its window slot,
  because it does not fit the room. Window starts then come in bursts of three
  or four, so the window works in batches.
- In the base capture, early renders and ordered views share 4 threads. An
  ordered job blocks its thread while it waits for an early render.
- Each capture ends with a serial stylesheet tail: 9.5 s head, 7.7 s base.
- Sidecar memory over its renders: RSS grows from 400 to 550 MiB after
  `describe` to 1 GiB within 200 to 1,700 renders. It is V8 heap growth, not a
  leak. With a lower V8 growth factor, each sidecar lives through a whole
  capture of about 1,800 renders below 0.95 GiB.
- Not the causes: the window size, validation, encoding (0.8 ms a view), and
  the CPU share of the core (about 0.8 CPU).
- Local untimed builds with released window slots, no render-count rule, and
  a 1,024 MiB V8 old-space limit started 13 sidecar processes instead of 102.
  With an 8-thread capture pool the build took 988 s, 167 s less than main,
  but its core held 300 to 500 MiB more in the later phases. With early renders
  on a short-lived pool instead, the core matched main, and the build took
  1,154 s: its captures were about 60 s shorter, and its single-render later
  phases, which these changes do not touch, varied by more than that between
  runs.

## User decisions

Answered on 2026-12-02 by the performance orchestrator, under Cal's
performance delegation. It also approved the design calls and the file list.

- Decision 1: option E, with the proposed protocol text for
  `docs/protocol/mokly-comparison-serving.md` as written. Conditions: a test
  pins the kept set, the same views whatever order the renders end in, with
  and without a trim; a test shows that a view that cannot fit frees its
  window slot at once and keeps its validation facts; the byte proof on
  Conductive #709 shows today's kept set. The other options were A, B, C,
  and D below.
- Decision 2: option F, with the proposed protocol text for
  `docs/protocol/mokly-sidecar.md` and `docs/protocol/mokly-sidecar-memory.md`
  and one more sentence for a Node without the flag. Conditions: the sidecar
  detects the flag before it sets it; without the flag it prints nothing and
  keeps V8's default growth; standard error stays as on `main` in both cases;
  Serve keeps the 500-render rule and its heap settings; the 1 GiB memory
  recycle stays in `build` and `publish`. The other options were A, C, E,
  and G below.
- Memory: keep the short-lived early-render pool, because the 8-thread pool
  lowered the lowest MemAvailable by 213 MiB.
- Standard error of the byte proof, answered on 2026-12-02 for review
  finding 10: the orchestrator narrows its condition "standard error stays as
  on `main`". The proof requires equal stdout, equal Mokly lines with their
  counts, the same set of distinct consumer lines, and no line from the heap
  setup. A consumer line, such as a React warning, repeats once for each
  sidecar process, so its count changes between runs on `main` too.
- File names in `packages/mokly/src/sidecar`, answered on 2026-12-02 for
  review finding 11: the module keeps the written snake_case rule, and the
  choice of the folder's rule goes to Cal in
  `plans/follow-ups/sidecar-file-name-convention.md`. It does not hold the
  pull request.

## Design calls

Design calls of 2026-12-02, my calls:

- **Early renders get their own threads in `build` and `publish`.** The early
  renders of a base capture run on a pool of their own while they run, with the
  same limit, and the ordered window keeps the ordinary pool and the worker
  count. Serve keeps its composition. Reason: the ordered views stop waiting
  for threads that early renders hold. A permanent 8-thread capture pool was
  rejected, because its core held 300 to 500 MiB more in the later phases. The
  likely cause is that the allocator keeps the freed pages of idle threads;
  the threads of a short-lived pool exit and release them.
- **The capture reads its stylesheets in bounded parallel batches** through the
  capture window of its generation, then keeps them in route order under the
  same budget. The first failure in route order stays the returned error.
  Reason: it removes the serial tail and keeps the kept set.
- **One-shot sidecars request a fixed V8 heap growth factor of 1.5**
  (`--heap-growing-percent=50`), within the approved factor of at most two.
  It replaces V8's adaptive factor and is not a heap limit. Reason: with
  100%, four sidecars that no longer restart stayed at about 0.8 GiB each
  through the single-render phases, and a full local build
  peaked at 6,442 MiB with a lowest MemAvailable of 210 MiB, against 5,963 MiB
  and 422 MiB on `main`. With 50%, it peaked at 5,906 MiB with 339 MiB, and it
  was not slower.
- **A dropped view frees its own window slot at once**, also while other
  waiting inputs together exceed the room. The other slots keep the shared
  check. Reason: the approved text frees the place of such a view at once.
  Review fix round 2 extends the rule to a view that its ordered turn drops.
- **The follow-up items that point into the moved code and text are updated in
  this branch**, the line pointers included. Reason: the update costs no gate
  time here. `plans/follow-ups/folder-evidence-line-pointers.md` records an
  earlier choice to record such pointers instead.

## Decisions

### 1. Capture window stalls once the capture bound fills

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-graph/src/session_collection.rs:24-49`, `crates/mokly-compare/src/capture_collection.rs`.
- **Background:** The ordered consumer takes completed views in route order.
  It frees a window slot only while the waiting encoded views fit the room
  that the capture bound has left. The protocol rejects fixed batches,
  because one slow view leaves the other workers idle.
- **Problem:** When the bound is full, the room is near zero, so every view
  that completes before an earlier route keeps its slot.
- **Impact if no action:** About 85% of each Conductive capture runs batch-like.
  The head capture took 10 to 14% longer than with released slots.
- **Root question:** How can the capture keep every window slot busy until its
  last view, while what it holds stays within its bound and the set of views
  that it keeps does not depend on when renders end?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Free each slot at completion. A waiting view that does not fit the
    room keeps only its validation facts. At its turn, if it fits, the
    capture reads it again and keeps it when its identity is equal. The read
    again renders a second time on a cache miss, outside the window, which the
    protocol rejects. A restored document has a different charge. Effort:
    Medium.
  - **C.** As B, without the read again: such a view is never kept. Then a view
    is kept or not depending on when its render ended. Effort: Small.
  - **D.** Free each slot at completion, and let waiting views exceed the room,
    up to the window size. It changes the memory rule for waiting views.
    Effort: Small.
  - **E.** The room for views never grows during the window: the room that a
    trim frees beyond the summary's need stays unused. A view that does not
    fit the room when it completes can then never fit at its turn, so the
    capture drops its encoded bytes and frees its slot at once. Nothing is
    read twice, and the kept set is the same in every run. Without trims, as
    on Conductive, it keeps exactly today's views. Effort: Medium.
- **Left out:** A larger window, which gained 3% and the protocol rejects.
  Strict route order, which the protocol rejects; E keeps every view that it
  keeps.
- **Wider fix:** None. The window rule itself is the place.
- **Previous examples:** `plans/follow-ups/early-base-capture-evicted-results.md`.
- **Recommendation:** E. It frees the slots with no second read and keeps the
  kept set deterministic. The options check recommended it over my first
  choice, B.
- **Action:** answered on 2026-12-02: E. See "User decisions".

### 2. Sidecar restarts in build and publish

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-sidecar/src/pool_recycle.rs:8`, `docs/protocol/mokly-sidecar-memory.md:33-37`.
- **Background:** The pool recycles a sidecar after 500 renders or above
  1 GiB RSS. A new sidecar starts Node, restores the generation, and runs
  `describe` again, about 1.1 to 1.6 s, with cold compiled code.
- **Problem:** V8's default limit lets the heap grow to four times its live
  size, so a quarter of the sidecars reach 1 GiB, and the 500-render rule
  restarts the rest. A Conductive build starts about 102 sidecars.
- **Impact if no action:** Most restarts fall in compare views and output,
  where one render at a time runs, so each restart adds about 1.2 s.
- **Root question:** How can `build` and `publish` stop restarting healthy
  sidecars, while each sidecar's memory stays bounded and no render that works
  today fails?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **C.** No render-count rule in `build` and `publish`, and a V8 old-space
    limit of 1,536 MiB through `NODE_OPTIONS`. Measured: no restart in the
    captures and RSS 0.70 to 0.92 GiB. A render that needs more than that heap
    then fails, where today it works. The limit also reaches PostCSS children.
    Effort: Medium.
  - **E.** No render-count rule in `build` and `publish`, with V8's default.
    Measured: 20 instead of 32 restarts in the captures. Memory rises, because
    each sidecar runs up to 1 GiB. Effort: Small.
  - **F.** No render-count rule in `build` and `publish`, and the sidecar sets
    `--heap-growing-percent` at its start when Node has that flag. No hard
    limit, so no render can fail through it. Measured once: no restart in the
    captures and RSS 0.81 to 0.94 GiB. The flag is internal to V8, so a later
    Node can drop it, and then each sidecar prints one V8 error line. Effort:
    Medium.
  - **G.** Run a full collection in the sidecar before a memory restart, and
    restart only when it stays above 1 GiB. A new sidecar method. Effort:
    Large.
- **Left out:** A low hard limit, which thrashed: 320 MiB made a capture six
  times slower. Starting the next sidecar before the limit, which adds about
  0.5 GiB for each slot. The same change in Serve, which needs Serve
  measurements and the stale-module work of
  `plans/follow-ups/restored-require-module-cache.md`.
- **Wider fix:** None beyond the options.
- **Previous examples:** None found.
- **Recommendation:** F. It removes the restarts without a new way for a
  render to fail. C is the measured fallback when you accept that failure
  mode.
- **Action:** answered on 2026-12-02: F. See "User decisions".

## Milestone 1: Documentation and protocol

Depends on: none

- [x] Apply the approved text of decision 1 to
      `docs/protocol/mokly-comparison-serving.md`.
- [x] Apply the approved text of decision 2 to `docs/protocol/mokly-sidecar.md`
      and `docs/protocol/mokly-sidecar-memory.md`, with the sentence for a
      Node without the flag.

## Milestone 2: Capture window and stylesheet reads

Depends on: 1

- [x] Red tests: the kept set is the same whatever order the renders end in,
      with and without a trim; a view that cannot fit frees its window slot at
      once and keeps its validation facts; a collector without the new method
      keeps today's slot hold.
- [x] Decision 1 in `crates/mokly-graph` (`collection.rs`,
      `collection_jobs.rs`, `session_collection.rs`),
      `crates/mokly-compare/src/capture_collection.rs`, and the forward in
      `crates/mokly-server/src/comparison_collector.rs`.
- [x] Red test, then the parallel stylesheet reads in
      `crates/mokly-compare/src/capture_styles.rs`: route-order retention and
      the first failure in route order.

## Milestone 3: Early renders and restarts in build and publish

Depends on: 1

- [x] Red tests, then the short-lived early-render pool in `build` and
      `publish` (`crates/mokly-cli/src/capture_workers.rs`,
      `render_runtime.rs`, `static_setup.rs`).
- [x] Red tests, then decision 2: memory-only recycling in `build` and
      `publish` (`crates/mokly-sidecar`), the heap growth request in the
      sidecar environment, and the detection and setting in the sidecar
      (`packages/mokly/src/sidecar.ts` and a new module beside it).
- [x] Update the READMEs of `mokly-graph`, `mokly-compare`, `mokly-cli`, and
      `mokly-sidecar`, and `packages/mokly/README.md` when it names the rule.

## Milestone 4: Proof, commit, review, and pull request

Depends on: 2, 3

- [x] Strict byte comparison of the full Conductive output and of
      `examples/basic` against main, with the same stdout and stderr lines;
      equal kept-view counts and bytes of both captures in a timed run.
- [x] Three interleaved untimed pairs with memory and swap counters.
- [x] Targeted tests, the repository suite, and the complete gate.
- [x] Commit and push, then send the SHA for the official check.
- [x] Review the diff against `origin/main` with the `implementation-review`
      skill, fix the `fix now` findings, re-review once, and report.
- [ ] Delete this plan, as the `plans` skill says under "Deleting the plan".
- [ ] Open the pull request into `main` and wait for CI.
