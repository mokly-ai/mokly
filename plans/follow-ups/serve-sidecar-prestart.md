# Avoid sidecar startup waits during background renders

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #225 and its completed plan, one of the
  three follow-ups of its acceptance decision.
- **Location:** `crates/mokly-sidecar/src/pool_leases.rs:16` (`acquire`),
  `crates/mokly-sidecar/src/pool.rs:125` (`spawn`),
  `crates/mokly-sidecar/src/pool_exchange.rs:60` (`Pool::request_call`), and
  `crates/mokly-cli/src/serve_pool.rs:126` (`ServePool::pool`).
- **Reason:** On 2026-10-28 the coordinating agent accepted the missed targets
  of PR #225 and deferred pool startup work outside its pass scheduler.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Background pass:** the work of Serve after readiness that renders or
    restores every view, to fill the render cache and the usage of every
    entry detail.
  - **Sidecar pool:** the Node render processes of `mokly-sidecar`. Each
    sidecar must replay the bundle generation before its first render.
  - **Orchestrator:** the agent that coordinated the performance pull
    requests of 2026-10-27 to 2026-10-29 and answered their decisions for
    the user.
  - **Changes:** the Mokly review of the views that differ between the working
    tree and its base commit, which Serve classifies again after each edit.
  - **Return pass:** the idle Serve worker that replaces each process of the
    base commit with a process of the working tree, after each published
    Changes result.
- **Background:**
  - PR #225, merged on 2026-10-28, rendered the background pass in a sliding
    window of the smaller of the worker count and the sidecar count. On
    2026-11-18, #330 replaced the sidecar count with the memory-permitted pool
    capacity, at `crates/mokly-cli/src/serve_delivery.rs:189`
    (`background_batch`).
  - The pool spawns its processes on demand, in `acquire` at
    `crates/mokly-sidecar/src/pool_leases.rs:16` and `spawn` at
    `crates/mokly-sidecar/src/pool.rs:125`. Each spawn took
    about 0.3 s, and each replay of the generation 0.2 to 0.3 s, in
    parallel.
  - `Pool::request_call` at `crates/mokly-sidecar/src/pool_exchange.rs:60`
    starts a process when the slot of a request has no process. A slot has no
    process in these cases:
    - No process used the slot yet.
    - `Pool::recycle` ended its process at 500 renders or under memory
      pressure, at `crates/mokly-sidecar/src/pool_recycle.rs:28`.
    - Its process crashed or timed out.
    - Its process served the base commit. `Pool::isolate` at
      `crates/mokly-sidecar/src/pool_sources.rs:36` ends that process first.
  - On `examples/basic`, the first wave of the pass waited 0.75 to 0.85 s
    while the pool spawned five more sidecars and replayed the generation on
    each. The pass took 4.9 to 5.3 s against a 4 s target.
  - On 2026-10-28 the orchestrator accepted the measured result and left the
    pre-start to a later item. PR #225 named two approaches: start the
    sidecars and replay the generation before the pass, or let a request
    take the first sidecar that becomes ready.
  - Serve builds its sidecar pool once, at
    `crates/mokly-cli/src/entry_serve.rs:86` (`ServeServices::new`). So a
    watched rebuild keeps the started processes. After the rebuild, each
    process that did not bundle loads the new generation when its first
    render reaches it.
  - On 2026-11-20, #394 added the
    [render store](../../docs/protocol/mokly-render-store.md). It keeps the
    documents that Serve renders, so that a later Serve process can reuse
    them. A restart can restore complete head documents from it without a
    sidecar render. So such a restart starts fewer sidecars in its first pass.
  - Such a restart can leave head slots without a process. A head slot is a
    place in the pool for a process of the working tree. The first edit after
    an unchanged restart can then start the missing processes, about 0.35 s
    slower. The
    [store-served startup head slots item](./store-served-startup-head-slots.md)
    plans a fill of those slots.
  - On 2026-11-20, #351 added the
    [return warm-up](../../docs/protocol/mokly-sidecar-return-warmup.md). #394
    extended it on the same date. After the first Changes result, the return
    pass gives each new or cold head process one warm-up while Serve is idle.
    The warm-up prepares the newest head generation and replays recent renders.
  - A cold start still starts its sidecars on demand in its first pass.
- **Problem:** The first sidecar renders of a cold Serve start wait while each
  process starts and loads the generation. A later pass waits the same way
  only at a slot without a process, such as after a recycle.
- **Impact if no action:** Each cold Serve start keeps this wait in its first
  pass. It was about 0.8 s on `examples/basic` on 2026-10-28.
- **Root question:** How does the background pass start rendering without
  waiting for sidecar startup?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** Start the sidecars of the window and replay the generation before
    the pass begins. Effort: Medium.
  - **C.** Let a waiting render take the first sidecar that becomes ready,
    instead of a sidecar that still starts. Effort: Medium.
- **Left out:** A larger render window. The window already equals the smaller
  of the worker count and the memory-permitted sidecar capacity. More renders
  would only queue.
- **Wider fix:** C. Every request, not only the pass, then avoids
  a wait for one starting sidecar.
- **Previous examples:** None found.
- **Related:**
  - [coalesce-document-composition.md](./coalesce-document-composition.md)
    owns the document and stylesheet cache follow-ups of the same acceptance
    decision. It removes repeated cache work.
  - The
    [large React startup item at its last commit](https://github.com/mokly-ai/mokly/blob/75bacb9d016205c804633b79ff0e8496c6c07929/plans/follow-ups/large-react-startup.md):
    a shared cost, the start of Serve, which that item measured up to usable
    startup. It closed on 2026-11-01, when large React startup measured 3.69
    to 3.72 s cold and 3.56 to 3.63 s warm.
  - [serve-head-generation-preload.md](./serve-head-generation-preload.md): a
    shared cost, the generation load of a sidecar before its first render.
    Use the three measured attempts of that record before option B here,
    because none of them gave a net edit gain.
  - [store-served-startup-head-slots.md](./store-served-startup-head-slots.md):
    the same start wait at the first edit after a stored restart, which its
    return-pass fill removes.
  - [sidecar-loaded-state-selection.md](./sidecar-loaded-state-selection.md):
    it also changes the order in which the pool gives slots to requests, so
    design the two changes together.
  - [sidecar-boot-and-encoding.md](./sidecar-boot-and-encoding.md): it
    shortens each sidecar start, so it shrinks the wait that this item removes.
  - [default-sidecar-count.md](./default-sidecar-count.md): its default pool
    size sets how many sidecars a cold start can start in its first pass.
  - [renderer-links-serve-test-times-out-on-slow-runners.md](./renderer-links-serve-test-times-out-on-slow-runners.md):
    a weak link, the same wait. Its test makes Serve recycle a sidecar at 500
    renders inside a 30-second limit, so the start after the recycle counts
    against that limit. Neither answer depends on the other.
- **Recommendation:** C. Pool-level acquisition removes the wait on a starting
  sidecar for every request while keeping on-demand startup. The record first
  recommended B.
- **Action:** fix after merge, apply C, because the pool scheduling change lies
  outside the pass scheduler that found the startup wait.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/parallel-background-pass.md?plain=1#L93).
