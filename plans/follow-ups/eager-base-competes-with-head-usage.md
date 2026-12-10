# Eager base work competes with head usage

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Category:** Performance.
- **Owner:** Cal (@calummoore).
- **Added:** 2026-11-21, from the branch
  `calummoore/mokly-eager-base-preparation-5dkn`, after the performance
  orchestrator accepted its Ready-only cold source policy.
- **Location:** `crates/mokly-server/src/background.rs:99` to line 150,
  `crates/mokly-server/src/background_batch.rs:49` to line 66,
  `crates/mokly-server/src/changes_background.rs:34` to line 41,
  `crates/mokly-cli/src/serve_eager_admission.rs:42` to line 48,
  `crates/mokly-cli/src/serve_gate.rs:102` to line 160,
  `crates/mokly-cli/src/serve_pool.rs:166` to line 178,
  `crates/mokly-sidecar/src/pool_eager.rs:14` (`eager_claim`) to line 66,
  `scripts/large/options.ts:22` (`options`),
  `scripts/large/benchmark.ts:68` (`benchmark`) to line 74,
  `docs/protocol/mokly-timings.md:185`, and the Admission section of
  `docs/protocol/mokly-eager-base-preparation.md`.
- **Reason:** On 2026-11-21 the owner accepted the Ready-only policy and gave
  this investigation to the time after the merge, so it does not block the
  eager base preparation pull request.

- **Terms:**
  - **Head usage pass:** The background pass of Serve that renders, or reads
    from the render store, every view of the working catalogue after
    readiness. `UsagePass` in `crates/mokly-server/src/background.rs` runs it.
  - **Eager base preparation:** The base catalogue work that Serve starts
    before the head usage pass ends. Its contract is
    `docs/protocol/mokly-eager-base-preparation.md`.
  - **Base bundle:** The eager sidecar call, `Call::Bundle`, that bundles the
    base catalogue during base validation.
  - **Usage window:** `Window` in `crates/mokly-server/src/background_batch.rs`,
    the started head views of the pass. A view leaves its count at the handoff
    of its sidecar stage, but its whole future can still run.
  - **Default pool:** The sidecar pool that Serve starts when neither
    `--sidecars` nor `MOKLY_SIDECARS` sets its size, with one slot for each
    logical CPU that Serve can use.
- **Background:**
  - Serve compares the working catalogue, the head, with the catalogue at
    the merge-base commit, the base. Changes classification starts only after
    the head usage pass ends.
  - Current `main` runs the accepted Ready-only policy in this order:
    - Serve starts eager base preparation when the working configuration of
      a head preparation attempt validates and the configured sidecar size is
      at least three. At a configured size of one or two, the classification
      prepares the base serially after the head usage pass.
    - The Git pin, the checkout sample, and the load of the base
      configuration start at once.
    - When the working configuration names a renderer or PostCSS, the
      preparation leases an existing complete extraction. A pure HTML
      configuration probes no cache and adds no cache notice.
    - With a complete lease, discovery, the extraction, and the clean
      dependency identity reads also run at once. This is the warm path.
    - Without a complete lease, that work waits for the first successful
      readiness of Serve. Later edits do not wait for readiness.
    - Dependency selection, the install, and base validation, which includes
      the base bundle, wait for the final adopted head, after any watch
      recheck.
    - Early base renders, capture, comparison, and publication wait for the
      complete head usage pass.
    - Pending statuses, steps, warnings, and diagnostics stay silent until
      the current classification adopts them.
  - The eager sidecar admission rules are in force:
    - At most one eager sidecar call runs at a time.
    - It shares the one pool and its default memory admission with head
      calls. Each call holds a claim until it ends. A claim is the place of
      one sidecar call in the shared capacity of the pool, which the default
      memory admission sets.
    - Serve admits an eager call only when no head call waits for admission
      and no whole HTTP render runs.
    - The call needs a free claim and an eligible slot together. An eligible
      slot is an empty slot or an idle process of a base source root. An
      eager call never takes the warm head process or another head process.
    - At a current capacity of one, eager preparation makes no sidecar call.
      At two or three, an eager call waits until the pass has started its
      last view. At four or more, it has no such wait.
    - Eager work adds no head reservation, no new worker, no OS priority
      change, no timer, no retry, and no sleep.
  - The owner, under the delegation of the user, made this decision on
    2026-11-21. Ready-only is the accepted policy. HeadBundleOrReady, which
    started cold discovery when the head bundle of the attempt ended, is not
    chosen. The owner accepted a cold first Changes gain of 0.72 s, below the
    original target of 1.5 s, for readiness and first-edit safety.
  - The accepted measurement used the `mokly-cloud` catalogue, the same dist,
    and main `36cfd7cf7` as the control. It ran four warm rounds with a
    one-line change, four warm unchanged rounds, and four alternating cold
    ten-edit pairs with fresh caches and a quiet-snapshot gate. Each candidate
    had its own control run, and the control column gives both runs. The
    quiet-snapshot gate guards each run against the snapshot agent of the
    workspace.

    | Measure                       | Control, Head / Ready run | HeadBundleOrReady                    | Ready                  |
    | ----------------------------- | ------------------------- | ------------------------------------ | ---------------------- |
    | First Changes, warm one-line  | 4.25 s / 4.30 s           | 3.97 s, -0.28, 4 of 4                | 3.65 s, -0.65, 4 of 4  |
    | First Changes, warm unchanged | 4.03 s / 3.92 s           | 3.45 s, -0.58                        | 3.38 s, -0.54          |
    | First Changes, cold           | 15.05 s / 15.25 s         | 13.55 s, -1.50                       | 14.53 s, -0.72, 4 of 4 |
    | Readiness, warm one-line      | 1,260 ms / 1,237 ms       | 1,361 ms                             | 1,262 ms               |
    | Readiness, warm unchanged     | 1,298 ms / 1,231 ms       | 1,243 ms                             | 1,247 ms               |
    | Readiness, cold               | 3,444 ms / 3,482 ms       | 3,615 ms, +171, about +350 in 3 of 4 | 3,472 ms, equal        |
    | First edit, warm one-line     | 2.22 s / 2.21 s           | 2.38 s                               | 2.25 s                 |
    | First edit, warm unchanged    | 2.16 s / 2.35 s           | 2.27 s                               | 2.29 s                 |
    | Cold ten-edit peak memory     | 3,127 MiB / 3,171 MiB     | 3,087 MiB, -1.3%                     | 3,166 MiB, -0.1%       |

  - The record of that measurement names no edited file. The other
    `mokly-cloud` rounds of the performance orchestrator in 2026-11 used one
    official edit. It changed the `TITLE` text on line 35 of
    `docs/mockups/src/screens/product/settings/slug-editor.tsx` in their
    `mokly-ai/mokly-cloud` checkout. In this repository, that line holds other
    text. A cold ten-edit session started Serve with a new cache directory and
    made ten such edits.
  - Local scale evidence on the full large React fixture, 5,850 documents:
    - The control was main `77021d88c`, not main `36cfd7cf7`. The host had
      4 vCPU. Each candidate ran four interleaved rounds against the control,
      with the default pool and memory admission on.
    - The host was not calm. A read-only `/proc` read showed that the
      workspace runner used 189.37 CPU seconds in 129.873 wall seconds, which
      is 1.458 of the 4 cores. The owner then stopped further local timing
      rounds.
    - Nobody measured the Ready-only policy locally on this fixture.
    - HeadBundleOrReady, cold: first Changes had a control mean of 87.192 s,
      range 80.530 s to 98.024 s, and a candidate mean of 88.685 s, range
      82.735 s to 99.637 s. Head usage went from 57.594 s to 61.380 s.
      Readiness went from 4.002 s to 4.097 s.
    - HeadBundleOrReady, warm: first Changes had a control mean of 60.936 s,
      range 53.910 s to 71.334 s, and a candidate mean of 61.315 s, range
      54.741 s to 68.318 s. Head usage went from 35.580 s to 36.547 s.
      Readiness went from 1.215 s to 1.252 s. All eight warm starts hit the
      bundle cache for both bundles.
    - The mean deltas, +1.493 s cold and +0.379 s warm, do not prove a small
      regression with this spread.
    - The first candidate had no cold source bound. Against the same control,
      its warm first Changes went from 45.469 s to 46.318 s, and its head
      usage from 27.029 s to 28.716 s. This also suggests contention. That
      candidate also made cold readiness slower, and the owner rejected it.
  - Source facts, separate from the measured effects:
    - The head usage pass can keep the cores about 90% busy.
    - One bundle call can use about 55% of four cores.
    - One spare sidecar claim does not bound CPU, because one call runs both
      a Node process and an esbuild process.
    - Since #479 on 2026-11-22, the pool sends `prepareContext` before the
      base `bundle` call when the configuration names a PostCSS module. The
      PostCSS child of the base context then starts during that call.
    - Views that the render store serves use CPU, but they make no sidecar
      call. So a gap in sidecar calls does not show an idle view slot.
    - The pass calls `PendingChanges::dispatched` when it has started its last
      view. The full final window can still run after that call.
    - `Window::has_room` counts only the views that have not handed off. A
      handed-off view can still do Rust completion work and make later head
      calls. `Window::is_empty` is true only when every started view ended.
    - `UsageCapacity` in `crates/mokly-cli/src/serve_delivery.rs` bounds each
      stage of the pass by the smaller of the worker count and the sidecar
      limit. The sidecar limit can shrink while the pass runs.
    - Under the Ready-only policy, cold discovery, extraction, and identity
      reads start after readiness. So they also run beside the pass. A bound
      on the base bundle does not cover them.
  - Predictions, not measured:
    - A bound on the base bundle can lower its contention with the head usage
      pass on large catalogues.
    - When the usage window stays full until its end, the bound removes most
      bundle overlap. So it can lose the warm gain on the basic fixture.
    - When every allocated slot holds a head process, the empty-or-base-root
      rule gives the base bundle no slot. The end of a head view makes its
      process idle, not empty. So a cold start can then get no bundle overlap.
  - The acceptance of #461 at `87e8984cf` recorded a cold first Changes gain
    of 0.80 s on `examples/basic` with 4 sidecars: 12.16 s on main
    `793d0c77d` and 11.36 s on the candidate. No record in the repository
    gives the warm gain on `examples/basic`.
- **Problem:** Eager base work runs beside the head usage pass and can take
  the CPU that the pass needs. On the large React fixture, noisy local rounds
  of the HeadBundleOrReady policy made head usage 3.8 s slower cold and 1.0 s
  slower warm.
- **Impact if no action:** Large catalogues can keep a slower head usage pass
  and a later first Changes while eager base work runs beside the pass. The
  noisy local rounds can neither prove nor rule out this cost, and nobody
  measured the Ready-only policy on the large React fixture.
- **Root question:** How can Serve prepare the base early without slowing the
  head usage pass on large catalogues?
- **Requirements:** Every option keeps these:
  - Every published byte stays equal on the basic, large HTML, large React,
    and `mokly-cloud` fixtures.
  - Readiness, head usage, and edits do not become slower beyond measurement
    noise.
  - The cold ten-edit peak memory of the whole process tree stays within 2%
    of the control.
  - Statuses, their text and order, warnings, progress lines, and bytes stay
    unchanged. Add no public option, environment variable, or setting.
  - Base capture, early renders, comparison, and publication stay after the
    complete head usage pass.
- **Measurement:** Every option needs these calm rounds first, because the
  local rounds were noisy.
  1. Before the rounds, give `benchmark:large` a value, such as
     `--sidecars default`, that starts a default pool.
     - Today the harness always passes `--sidecars` to Serve, at
       `scripts/large/benchmark.ts:68` (`benchmark`) to line 74. Its default
       count is 2, at `scripts/large/options.ts:22` (`options`).
     - At a count of 2, Serve starts no eager base preparation, at
       `crates/mokly-cli/src/serve_eager.rs:75` (`EagerAttempts::configure`).
       An exact count also starts the pool without memory admission, at
       `crates/mokly-cli/src/render_runtime.rs:131` (`Services::with_profile`).
     - With the new value, the harness passes neither `--sidecars` nor
       `MOKLY_SIDECARS` to Serve.
     - Keep 2 as the harness default, so that each existing command keeps
       its pool.
     - Add a case to the test
       `benchmark options reject unused generation flags and record opt-in limits`
       in `tests/large_process.test.ts`. Add a line to
       `tests/fixtures/large/README.md`.
     - The control commit predates the new value. Make the same change in
       the checkout of the control.
     - `docs/protocol/mokly-timings.md:185` says that the benchmark holds the
       sidecar count constant. A default pool keeps its limit. Memory
       admission can still start fewer sidecars. So the harness change also
       changes that protocol sentence. The owner approves that change first.
     - The value merges with its test case, its README line, and the
       approved change of `docs/protocol/mokly-timings.md`.
  2. On a calm host, measure the accepted Ready-only policy against its
     control on the full large React fixture and on `mokly-cloud`, cold and
     warm, in interleaved rounds. Record first Changes, head usage,
     readiness, the first edit, and the cold ten-edit peak memory of the
     whole process tree.
     - Run every arm in a default pool. On the large React fixture, use the
       value of step 1. Start the `mokly-cloud` rounds with
       `npx mokly serve --config mokly.config.json --debug-timings` from the
       repository root, without `--sidecars` and `MOKLY_SIDECARS`. Use the
       rounds and the memory method of the accepted measurement that
       **Background** describes.
     - Record, for each round, the count of logical CPUs that Serve can use.
       It sets the size of the default pool.
     - The cold run of the harness empties only the `renders` folder of the
       cache, at `scripts/large/render_store.ts:27` (`resetRenderStore`). It
       keeps the source, dependency, and bundle entries. So after the first
       extraction, each "cold" eager run of the harness takes the warm path.
     - Before each cold round, delete the cache folder of the arm. Serve
       prints that folder in its `Mokly cache:` line.
  3. Count a round only when its own timing records show that its policy
     ran:
     - A round of the Ready-only policy or of option A counts only when a
       `review.base-extraction` span starts before its first
       `serve.background` span ends.
     - A control round counts only when no `review.base-extraction` span
       starts before that point.
     - A cold round counts only when one of its `review.base-extraction`
       spans records `action` `extract`. A span that finds a complete
       extraction records `reuse`.
     - `CachedExtraction` writes these extraction spans, at
       `crates/mokly-compare/src/extraction.rs:60` (`acquire`) and line 99
       (`existing`). `UsagePass::fill_window` writes `serve.background`, at
       `crates/mokly-server/src/background.rs:90`.
  4. Give the owner every sample, its spread, and the effect of each option.
- **Measurement needs:**
  - Release builds of the control and of each candidate with the same dist,
    Node, npm, and esbuild.
  - One checkout and one fixture for each arm. The default `workspace`
    toolchain links the `node_modules` of the fixture to its checkout, at
    `scripts/large/toolchain.ts:33` (`prepareToolchain`). Before the `serve`
    scenario, the harness builds the release binary of its own checkout. It
    rejects a fixture whose binary differs, at
    `scripts/large/acceptance_build.ts:126` (`verifyAcceptanceBinary`).
  - A calm host with at least 4 vCPU and no other heavy process.
  - The full large React fixture and the `mokly-cloud` catalogue.
    `npm run fixture:large -- --variant react --root .context/large-react`
    makes the full fixture with its default sizes, as
    `tests/fixtures/large/README.md` says. The `mokly-cloud` catalogue is the
    cloud mockup catalogue, which now lives under `docs/mockups`.
  - The large React benchmark, with the value of step 1. Each call runs one
    scenario or `all`. The rounds need two scenarios:
    - `npm run benchmark:large -- --root .context/large-react --scenario serve`
      measures Serve startup and delivered Changes, cold and then warm.
    - `--scenario watch` measures three edits in one live Serve process. A
      call with only this scenario builds no release binary. So run it after
      a `serve` call in the same checkout. That call copies its release
      binary into the native package of the checkout, at
      `scripts/large/acceptance_build.ts:86` (`buildAcceptanceBinary`).
    - `--scenario all` also runs `build` and `changes`. `mokly build`
      prepares no base early, so `build` adds a large build outside the
      policy.
  - The report of the benchmark gives no head usage time. The timing file of
    each run holds its `serve.background` span. The harness writes that file
    to `.context/{scenario}-{state}-timings.json` under the fixture root, at
    `scripts/large/run_output.ts:37` (`finishRun`). The benchmark runs no
    interleaved control rounds.
  - The benchmark gives no cold ten-edit peak. Measure that peak with the
    method of the accepted measurement: cold ten-edit pairs with fresh caches
    and a quiet-snapshot gate.
  - A `--memory-stop-kib` value above the default of 1,750,000 KiB for the
    React rounds. `tests/fixtures/large/README.md` says that React Serve
    needs a larger stop. A safety stop records a failure.
  - Stable caches outside the repository and `/tmp`.
  - The same whole-tree memory accounting as the accepted measurement. The
    whole tree is the core, the sidecars, and esbuild together.
  - The approval of the owner for option C, for a root switch, and for the
    change of `docs/protocol/mokly-timings.md` in step 1.
- **Options:**
  - **A.** Measure an idle-slot bundle bound. The eager base bundle starts
    only when the current head usage pass actually leaves an idle view slot.
    Build A as a candidate, and measure it against the same control and the
    Ready-only policy, in the same rounds. A shipped A updates the Admission
    section of `docs/protocol/mokly-eager-base-preparation.md` in the same
    change. Cost: a new admission wait with its tests, a candidate in every
    round, and a change of a protocol rule. Risk: it can remove most bundle
    overlap and the gain that comes with it. Effort: Large.
    - The last dispatch alone is not enough. The full final window and the
      CPU work of handed-off views can remain. Warm store-hit views use CPU
      without sidecar calls.
    - Candidate condition: the pass has dispatched or skipped every route,
      and all unfinished whole-view futures of the current origin are fewer
      than the smaller of the worker limit and the current sidecar capacity.
      Count a handed-off view until its whole future ends.
    - Then the existing rules apply: no whole HTTP render, no queued head
      call, a free claim, and an eligible slot.
    - Check the condition against the current capacity at each admission
      attempt, because the capacity can shrink. Wake the wait through the
      existing signals. End it at once when the preparation is cancelled or
      its origin is replaced. Add no timer.
    - Check it before the claim and before the request, so that a bundle
      cache hit also waits. Hold no claim and no worker during the wait.
    - Keep the rule that an eligible slot is an empty slot or an idle
      process of a base root. A root switch of an idle non-warm head process
      needs a separate approval of the owner.
    - Do not promise cold overlap in a pool that holds only head processes.
      Do not promise the warm gain on the basic fixture.
    - Tests: a full final window of store hits keeps the bound closed with no
      sidecar call active. One whole-view end opens it only below the bound.
      A capacity shrink closes it again, and a capacity of one stays serial.
      A queued head call or a whole HTTP render still goes first. Use
      controlled channels, with no elapsed-time assertion and no sleep.
  - **B.** Keep the current policy, when calm measurements show no regression
    beyond noise. Cost: the rounds of **Measurement**, with no product change.
    Risk: when the rounds show a regression, A or C must follow. Effort:
    Medium.
  - **C.** Use a different CPU priority policy for eager base work, such as a
    lower OS priority. This adds an OS policy, so it needs the approval of
    the owner before any work. Cost: a priority rule for each operating
    system, and the same rounds as A. Risk: a lower priority also slows the
    base work that first Changes waits for. Effort: Large.
- **Left out:**
  - The wait for the last view start at every capacity. It fails the goal,
    because the full final window and the CPU work of handed-off views can
    still run after that start.
  - Serial base preparation after the head usage pass at every capacity. It
    fails the goal, because it gives up the accepted cold first Changes gain.
  - A separate base pool. The decision at
    `docs/protocol/mokly-eager-base-preparation.md:192-194` rejected it,
    because one memory bound would then need claims across two pools.
  - A timed wait or a retry. The Admission section allows no deadline, no
    retry, and no timed wait
    (`docs/protocol/mokly-eager-base-preparation.md:186-187`).
  - A root switch of an idle head process that is not the warm one. It breaks
    the rule that an eager call never takes a head process
    (`docs/protocol/mokly-eager-base-preparation.md:176-178`), and it needs a
    separate approval of the owner.
- **Wider fix:** C. A lower CPU priority covers all eager base work, also the
  cold discovery, extraction, and identity reads that A does not bound. It
  needs the approval of the owner for an OS policy.
- **Previous examples:** The Admission section already holds an eager call
  back while a head call waits or a whole HTTP render runs. At a capacity of
  two or three, it also holds the call until the last view starts
  (`docs/protocol/mokly-eager-base-preparation.md:173-184`). A base call of
  the classification waits while a foreground lease is held
  (`crates/mokly-cli/src/serve_gate.rs:143`).
  `plans/follow-ups/background-base-render-pool.md` records base jobs that
  held the shared render workers while foreground renders waited.
- **Related:**
  - [large-benchmark-release-build-limit.md](./large-benchmark-release-build-limit.md): each arm of the rounds here runs a cold acceptance build, which the harness stops after 600 s. A cold build took 541 s on 4 CPUs.
  - [eager-base-postcss-edit-peak-variance.md](./eager-base-postcss-edit-peak-variance.md): occasional higher edit peaks after head usage. That task covers memory spread, while this item covers CPU contention during usage.
  - [eager-base-warm-readiness-cost.md](./eager-base-warm-readiness-cost.md):
    the accepted warm readiness cost before usage. Its options can move more
    base work into usage, so both measurements must check head usage.
  - [cold-start-base-overlap-memory.md](./cold-start-base-overlap-memory.md):
    the memory of early base work beside head usage. This item covers its CPU
    contention with the head usage pass. Neither result answers the other.
  - [eager-claim-slot-ranking.md](./eager-claim-slot-ranking.md): the same
    `eager_claim` slot choice in `pool_eager.rs`, whose rule option A keeps.
  - [css-bundling-global-pool.md](./css-bundling-global-pool.md): a shared
    cost, because eager base preparation can bundle base roots on the global
    Rayon pool during the pass.
  - [background-base-render-pool.md](./background-base-render-pool.md): the
    same Serve gate in `serve_gate.rs`, where base work waits for head work.
  - [capacity-reading-sampling-cost.md](./capacity-reading-sampling-cost.md):
    the same code, because `Pool::eager_claim` runs `Pool::admission` at
    `crates/mokly-sidecar/src/pool_eager.rs:22`. That item makes this reading
    cheaper.
  - [native-html-head-usage-overhead.md](./native-html-head-usage-overhead.md):
    the same code, the head usage pass in the `serve.background` span. No arm
    of its option B runs the eager base work of this item, because every arm
    precedes #461 at `87e8984cf`.
  - [default-sidecar-count.md](./default-sidecar-count.md): the same code, the
    default limit, which sets the size of the default pool of step 1 of
    **Measurement**. Its option D can set the limit below 3, for example to 2
    on a host with 2 cores of 2 threads each. Serve then starts no eager base
    preparation, so step 3 of **Measurement** rejects those rounds.
  - [compact-copies-after-preparation.md](./compact-copies-after-preparation.md):
    the same code, the harness default of 2 sidecars at
    `scripts/large/options.ts:22`. That task keeps 2 sidecars on purpose, so
    that no arm starts eager base preparation. Step 1 of **Measurement** keeps
    that default.
  - [large-benchmark-memory-default.md](./large-benchmark-memory-default.md):
    the same code, `scripts/large/options.ts`, `tests/large_process.test.ts`,
    and the README of the large fixture. Its decision sets the memory stop
    that the React rounds here need.
  - [large-react-head-validation-timing.md](./large-react-head-validation-timing.md):
    the same code. Both items run the large React benchmark from one checkout
    for each arm.
  - [serve-pass-requested-views-first.md](./serve-pass-requested-views-first.md):
    the same code. Its options B to D change the start order of
    `UsagePass::fill_window` and the `Window` of `background_batch.rs`, whose
    state option A reads. Neither item waits for the other.
  - [timings-table-omits-capture-stages.md](./timings-table-omits-capture-stages.md):
    the same file. A new row of its table moves the line
    `docs/protocol/mokly-timings.md:185` that step 1 of **Measurement**
    changes. Update the line number in the change that lands second.
  - `plans/follow-ups/serve-edit-background-pass-split.md`: the same cause.
    Base work that runs beside the background pass of Serve competes with it
    for CPU, which limits the gain of option D there. Neither item waits for
    the other.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: a weak link, the
    same page. Its work adds a row for the new `output.views` span to the
    core span table of `docs/protocol/mokly-timings.md`, which moves the line
    `:185` that step 1 of **Measurement** changes. Update the line number in
    the same change. Neither item waits for the other.
  - [decisions-with-several-rejected-alternatives.md](./decisions-with-several-rejected-alternatives.md): a weak link, the same lines. A rewrite of the decision at `docs/protocol/mokly-eager-base-preparation.md:190` under option A there moves the lines that this item cites. Neither item waits for the other.
- **Recommendation:** B. The calm rounds come first in every option, and no
  calm round yet shows a regression that A or C would remove. C best protects
  the codebase, because it covers all eager base work.
- **Action:** ask the user, because no option is clearly best before the calm
  rounds, and those rounds change a sentence of
  `docs/protocol/mokly-timings.md`.
