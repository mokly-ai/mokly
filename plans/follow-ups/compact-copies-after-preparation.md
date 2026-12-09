# Keep or probe the copies after Serve preparation

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-19, from branch `calummoore/mokly-publish-path`, at the
  decision of the performance orchestrator, which owns this item.
- **Location:** `crates/mokly-cli/src/serve.rs:68` (`CatalogueServe::prepare`,
  the `prepared.clone()` that it passes to `graph.prepare`) and
  `crates/mokly-cli/src/serve_state.rs:118` to line 119
  (`NativeServeState::project`, the copies `(*snapshot).clone()` and
  `(*snapshot.generation).clone()`).
- **Reason:** The measured slowdown has no proven cause, so a change of these
  copies needs its own probe and measurement.

- **Category:** Performance.
- **Terms:**
  - **Startup usage pass:** the first `serve.background` pass of Serve, which
    renders or restores every view after the first publication.
  - **Render store:** the on-disk cache of complete Serve documents that a
    later Serve process reuses, under the
    [render store rules](../../docs/protocol/mokly-render-store.md).
  - **First Changes result:** the first `ready` or `unavailable` status of the
    Serve comparison with the base commit, under
    [Changes in Serve](../../docs/protocol/mokly-changes.md#changes-in-serve).
  - **mokly-cloud:** the archived repository `mokly-ai/mokly-cloud`, which
    #350 combined into this repository on 2026-11-20, with its catalogue in
    `docs/mockups`.
  - **Performance orchestrator:** the coordinating session of the Serve speed
    work of 2026-11-18 to 2026-11-24.
- **Background:**
  - Each Serve preparation copies the prepared catalogue before
    `graph.prepare` and then drops the original. Each projection copies the
    projected snapshot and its generation, then drops the projected values.
    Neither copy changes output.
  - Branch `calummoore/mokly-publish-path` removed both copies in commit
    `f9388f441`, because they cost time between the end of `graph.prepare`
    and the publication: 2.9 ms on `examples/basic` (1.9 ms to copy and drop
    the projected snapshot, 1.0 ms to drop the catalogue copy) and 16.2 ms on
    the large React fixture of `scripts/large/` (5,850 documents: 11.1 and
    2.4 ms for the snapshot, 2.7 ms for the catalogue), means of release
    builds on 4 vCPU on 2026-11-19. The copy of the catalogue itself runs
    before `graph.prepare`, and no run measured it. Commit `10487c8cc`
    restored both copies.
  - Without the copies, the startup usage pass of the large React fixture
    took 2.4 s longer, about 4.7%, in 5 of 6 interleaved rounds: 53.6 s
    against 51.1 s with the copies, and 51.6 s on `main`.
  - On mokly-cloud, the same commit gave the first Changes result 0.53 s
    later than `main`, later in 10 of 12 pairs, with a startup usage pass
    about 0.3 s to 0.5 s longer.
  - The work counts were identical: the same numbers of rendered documents,
    fragments, sidecar renders, cache hits, misses, and evictions, and
    process recycles. The time rose in the core render spans and in the
    sidecar render spans alike.
  - The large HTML fixture and `examples/basic` showed no difference.
  - The cause is not proven. The best guess is a memory layout effect: the
    copies give the render generation and the first snapshot freshly
    allocated, compact data, which the renders of JavaScript entries then
    read.
  - On 2026-11-19 the performance orchestrator chose to keep both copies.
  - Since 2026-11-20, #394 lets the startup usage pass restore each view that
    the render store holds, with no render. The measurements of 2026-11-19
    predate #394.
- **Task:**
  1. Do not remove either copy without a new startup measurement of a large
     JavaScript catalogue.
  2. Probe whether a deliberate compact copy speeds up the renders, for
     example a copy of other prepared data after preparation, and find the
     data that the renders read.
  3. Measure the startup usage pass and the first Changes result against
     `main` on the large React fixture and on `docs/mockups`.
  4. Start each measured pass with an empty render store. The pass then
     renders every view, as in the runs of 2026-11-19.
  5. Give each arm its own checkout, one of `main` and one of the candidate.
     In each checkout, run `npm ci` and `npm run build`. Then generate its own
     large React fixture with
     `npm run fixture:large -- --variant react --root .context/large-react`.
     The harness rejects a fixture from another checkout with "The fixture
     binary differs from its release build", at
     `scripts/large/acceptance_build.ts:126`.
  6. Use 2 sidecars on both fixtures. A configured pool below 3 starts no
     eager base preparation, at `crates/mokly-cli/src/serve_eager.rs:79`. So
     no arm prepares the base during the pass. Eager base preparation merged
     on 2026-11-21 in #461, so the runs of 2026-11-19 had none. This item has
     no sidecar count for those runs. The harness default was 2 then, as now,
     at `scripts/large/options.ts:22`.
  7. On the large React fixture, run
     `npm run benchmark:large -- --root .context/large-react --scenario serve --sidecars 2`
     in each checkout. Each call makes a cold start and then a warm start.
     Before the cold start, the harness deletes only the `renders` folder of
     the Mokly cache. Then it waits until the cold start has written its
     documents to the store, so the warm start restores them. Count only the
     cold start. Each call overwrites the files under `.context` of the
     fixture root, such as `serve-cold-timings.json` and `measurements.json`.
     Copy them before the next call.
  8. On `docs/mockups`, delete the `renders` folder of the directory that the
     `Mokly cache:` line names. Do it before each start. Then start Serve from
     the root of the checkout with
     `npx mokly serve --config mokly.config.json --sidecars 2 --debug-timings 2> {file}`.
     Give each start a new file. `npm run build` installs a debug binary. A
     call of step 7 builds a release binary and installs it in the host
     native package. So run step 8 after step 7 in each checkout.
  9. Run 6 interleaved rounds on the large React fixture and 12 pairs on
     `docs/mockups`, the counts that gave the effect of 2026-11-19. Each round
     or pair starts each arm once. Alternate the arm that starts first.
  10. Check each counted start by its own records, on both fixtures. Count a
      start only when its own `render.store` records show an empty store. The
      last `render.store` record before the first `serve.background` end must
      show almost no `hits`. Compare only pairs whose `serve.background`
      `counts` records match in `documents`, `fragments`, and `cacheHits`.
      Read the startup usage pass from `durationMs` of the first
      `serve.background` end record.
- **Impact if no action:** A later change can remove a copy again and slow the
  startup usage pass of JavaScript catalogues without a visible reason.
- **Needs:** The records of the 2026-11-19 mokly-cloud measurement are not in
  this repository. The Task needs two checkouts, one of `main` and one of the
  candidate. Each needs its release build and its own large React fixture.
  The Task also needs the `docs/mockups` catalogue.
- **Done when:** A measurement shows whether a compact copy changes the
  startup usage pass, and this item records the result or the change merges.
- **Related:**
  - [large-benchmark-release-build-limit.md](./large-benchmark-release-build-limit.md):
    each arm's own checkout runs a cold acceptance build, which the harness
    stops after 600 s. A cold build took 541 s on 4 CPUs.
  - [eager-base-competes-with-head-usage.md](./eager-base-competes-with-head-usage.md):
    the same code, the harness default of 2 sidecars. That task adds a value
    that starts a default pool. It keeps the default of 2 that step 6 here
    uses.
