# Off-pool CSS bundling starts the global Rayon pool

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-17, from the options check of the parallel render input
  keys plan, on branch `calummoore/mokly-parallel-render-keys-6m85`.
- **Location:** `crates/mokly-css/src/delivery.rs:40` (`bundle`),
  `crates/mokly-cli/src/serial_stylesheets.rs:20` (`SerialStylesheets`),
  `crates/mokly-cli/src/serve_changes_native.rs:160` (`SerialStylesheets`),
  `crates/mokly-cli/src/serve_eager_native.rs:160` (`SerialStylesheets`),
  `crates/mokly-render/src/bundle.rs:52` (`describe`),
  `crates/mokly-render/src/bundle_styles.rs:131` (`prepare`) and line 196
  (`fill_uncovered`),
  `crates/mokly-render/src/bundle_class_maps.rs:15` (`ClassMapPath`) and line 25
  (`roots`),
  `crates/mokly-render/src/bundle_style_roots.rs:84` (`ClassMapCompiler::closure_bundle` call),
  `crates/mokly-render/src/stylesheet_class_maps.rs:27` (`ClassMapCompiler::class_maps`),
  line 50 (`StylesheetBundler::bundle` call), line 58 (`ClassMapCompiler::closure_bundle`),
  and line 80 (`CachedStylesheets::parallel_maps`),
  `crates/mokly-render/src/stylesheet_closures.rs:9` (`ClosureCompilations`),
  `crates/mokly-render/src/stylesheet_cache.rs:196` (`ClosureCompilations::take` on a cache miss),
  `crates/mokly-render/src/stylesheet_commit.rs:27` (release in `CachedStylesheets::commit`),
  `crates/mokly-graph/src/evaluation.rs:36` (`StylesheetBundler::bundle`),
  `crates/mokly-cli/src/serve_capture_workers.rs:25-27` (`workers`),
  `crates/mokly-render/src/graph.rs:153` (`local_input_digest` call) and line 228
  (`prepare_roots` call),
  `crates/mokly-render/src/bundle_styles.rs:123` (`local_input_digest` bundle),
  line 172 (Vite `bundle`), line 178 (`bundle_class_maps::roots`), and line 222
  (`fill_uncovered` bundle),
  `crates/mokly-render/src/stylesheet_class_maps.rs:91-98` (the scoped
  `parallel_maps` threads),
  and `src/bundler.rs:476` (`Bundler::load_file`) of the `lightningcss`
  1.0.0-alpha.72 dependency.
- **Reason:** Nobody measured the effect, and the branch that found it changes
  only render input key scheduling, so the measurement is a separate task.

- **Terms:**
  - **Render pool:** `ThreadWorkers` in `crates/mokly-graph/src/workers.rs`,
    the dedicated Rayon pool of the core for render, preparation, and
    comparison jobs.
  - **Global Rayon pool:** the process-wide Rayon pool. A parallel iterator
    uses it when its thread belongs to no pool.
  - **Base root:** a stylesheet root of the historical catalogue version that
    Serve's Changes prepares beside the live catalogue.
  - **Admission gate:** the Serve sidecar admission in
    `crates/mokly-cli/src/serve_gate.rs`, which `ScheduledPool` in
    `crates/mokly-cli/src/serve_pool.rs` calls. It serves foreground requests
    before queued base work.
  - **Stylesheet root:** one stylesheet bundle that Mokly compiles and
    delivers, a `StylesheetRoot` in `crates/mokly-css/src/types.rs`.
- **Background:**
  - The CLI sizes the render pool with `std::thread::available_parallelism()`,
    at `crates/mokly-cli/src/render_runtime.rs:137`. The doc comment of
    `ThreadWorkers` says that the pool is independent of global Rayon
    settings.
  - `bundle` creates a `lightningcss` `Bundler` at
    `crates/mokly-css/src/delivery.rs:41` and runs it on the calling thread.
    Its source provider reads only an in-memory map of prepared sources.
    So the bundle step reads no file and makes no sidecar call.
  - `lightningcss` 1.0.0-alpha.72 loads the imports of each stylesheet in
    parallel. Its `src/bundler.rs:476` calls `par_iter_mut` over the rules of
    the stylesheet. Its `bundler` feature enables `rayon`, and
    `crates/mokly-css/Cargo.toml:16` enables that feature.
  - `Cargo.lock` holds one `rayon` 1.12.0 and one `rayon-core` 1.13.0. Only
    `lightningcss` and `mokly-graph` depend on `rayon`. So `lightningcss` and
    the render pool use the same Rayon runtime.
  - A Rayon parallel iterator runs on the pool of its current worker thread.
    On a thread outside every pool, it runs on the global Rayon pool.
    `rayon-core` 1.13.0 creates that pool on first use, with
    `RAYON_NUM_THREADS` threads or one thread for each logical CPU. The pool
    stays until the process exits.
  - `ThreadWorkers::new` gives the render pool an explicit thread count. So
    `RAYON_NUM_THREADS` changes only the global Rayon pool.
  - Graph preparation bundles stylesheet roots through
    `RenderWorkers::stylesheets`, at `crates/mokly-graph/src/graph.rs:122`
    (`prepare_generation`).
    `ThreadWorkers::stylesheets` runs each root inside the render pool. So the
    parallel import loads of `lightningcss` stay on that pool.
  - `SerialStylesheets` in `crates/mokly-cli/src/serial_stylesheets.rs:20`
    wraps the render workers for Serve's background base work, at
    `crates/mokly-cli/src/serve_changes_native.rs:160`. It does not override
    `stylesheets`, so the trait default bundles each base root on the calling
    thread.
  - Since #461 on 2026-11-21, eager base preparation also wraps its workers in
    `SerialStylesheets`, at `crates/mokly-cli/src/serve_eager_native.rs:160`.
    Its contract is `docs/protocol/mokly-eager-base-preparation.md`. That
    preparation can bundle base roots while Serve still renders the live
    catalogue in its background pass.
  - Each Changes classification of Serve also builds a second render pool for
    its base capture and its early renders, at
    `crates/mokly-cli/src/serve_capture_workers.rs:25-27`.
    Its thread count is the smaller of the worker count and the number of
    sidecar calls that the admission gate runs at once. Both render pools name
    their threads `mokly-render-{index}`, at
    `crates/mokly-graph/src/workers.rs:184`.
  - That choice prevents a deadlock. A base root can wait at the admission
    gate while a foreground render holds a sidecar lease. On the shared render
    pool, enough waiting base roots would hold every worker that the
    foreground render needs. The first review of PR #228 found this deadlock
    on 2026-10-28, with the severity High.
  - The bundle step runs only after its source map is complete. So a base
    root waits at the admission gate, if at all, before the bundle step
    starts.
  - Each Serve base root that `lightningcss` bundles therefore runs its parallel
    import loads on the global Rayon pool, beside the render pool and the
    sidecar processes.
  - `describe` selects one `ClassMapPath` for each attempt. Outside Vite,
    `bundle_styles::prepare` passes the path to `bundle_class_maps::roots` at
    `crates/mokly-render/src/bundle_styles.rs:178`.
  - Before the class-map pass, `prepare_roots` reads the renderer or preview
    closure that later roots exclude. It calls `closure_bundle` at
    `crates/mokly-render/src/bundle_style_roots.rs:84`. On the cold path,
    `closure_bundle` uses a plain-CSS fork on the caller and applies its
    dependency usage at once. This path needs empty stylesheet stores and
    no live head store. `ClosureCompilations` keeps the compilation outside
    the stores if it fits within the remaining byte budget. On a cache miss,
    ordinary bundling reuses the kept compilation.
    The head batch compiles the closure root on a worker and releases any
    kept compilation for it at commit.
  - A plain-CSS base attempt outside Vite sends its class-map roots through
    `RenderWorkers::stylesheets`, as `ClassMapPath::BaseWorkers`. Serve runs
    this pass on the caller through `crates/mokly-cli/src/serial_stylesheets.rs:20`
    (`SerialStylesheets`). Build and publish run it on the render pool.
  - Outside Vite, a base attempt with a PostCSS context runs its class-map
    roots on the caller in root order through `ClassMapPath::BaseSerial`.
  - Under Vite, `bundle_styles::prepare` bundles the roots in order for
    every attempt to keep the full stylesheet scopes. It calls the compiler
    at `crates/mokly-render/src/bundle_styles.rs:172`. Under either adapter,
    `fill_uncovered` calls the compiler directly for uncovered CSS Modules at
    `crates/mokly-render/src/bundle_styles.rs:222`. Both calls bypass
    `RenderWorkers::stylesheets`.
  - Outside Vite, a head attempt calls `ClassMapCompiler::class_maps` directly
    from `roots` at `crates/mokly-render/src/bundle_class_maps.rs:34`.
    Since #451 on 2026-11-21, cold preparation compiles up to four plain-CSS
    roots at once when both stylesheet stores are empty. The batch needs at
    least two roots and two workers, a unique key for each root, and a
    plain-CSS fork for each compile. Each compile runs on its own scoped
    thread in `CachedStylesheets::parallel_maps`. The scope starts at
    `crates/mokly-render/src/stylesheet_class_maps.rs:91` and the threads
    start at line 98.
    These threads belong to no pool. So their import loads run on the global
    Rayon pool.
  - The serial fallback of `ClassMapCompiler::class_maps` calls
    `StylesheetBundler::bundle` in root order at
    `crates/mokly-render/src/stylesheet_class_maps.rs:50`.
  - Stylesheet resource evaluation calls the compiler directly at
    `crates/mokly-graph/src/evaluation.rs:36` after a miss in both the render
    cache and the generation's kept stylesheet text. Nobody traced the
    callers' threads for stylesheet resource evaluation, closure preparation,
    or the direct class-map bundle calls, including uncovered modules.
    On a thread outside every pool, the `lightningcss` import loads use the
    global Rayon pool.
  - Graph preparation calls `prepare_roots` at `crates/mokly-render/src/graph.rs:228`.
    Under the Vite adapter, it first bundles each local root through
    `bundle_styles.rs:123` from `graph.rs:153`. These calls also bypass
    `RenderWorkers::stylesheets`.
  - The class-map batch checks empty shared and local stores and distinct
    root keys at `stylesheet_class_maps.rs:34-36`, with no head-store check.
    Other attempts call `bundle` for each root in order at line 50.
  - The class-map pass runs in each side preparation of a JavaScript catalogue,
    in Serve, `mokly build`, and `mokly publish`. The direct calls in the
    latter two commands can also use the global Rayon pool.
  - No run measured the effect. The threads of the global pool are idle
    between bundles. During a bundle, they compete for CPU with the render
    workers and the sidecars. Nobody measured their memory either.
  - Any later fix must keep two constraints. No base root may wait at the
    admission gate on a worker that foreground renders need. The core must
    bound its runnable threads and its memory.
  - Candidate directions for a later decision. None of them is chosen:
    - Change nothing. By default, the global pool keeps one thread for each
      logical CPU.
    - Split each off-pool root job. Keep the source preparation, which can
      wait at the admission gate, on the caller. Run the pure `lightningcss`
      bundle step on the render pool. That step makes no sidecar call, so it
      cannot hold a worker at the gate. This needs a split between
      preparation and bundling in `mokly-css`, and a change at each off-pool
      call site.
    - Build the global Rayon pool once at process start, with a small fixed
      size such as one thread. The second pool stays. The call must run
      before any Rayon use, and the setting applies to every dependency in
      the process.
    - Run base stylesheet bundling on the separate background base pool that
      `plans/follow-ups/background-base-render-pool.md` proposes. That pool
      adds its own bounded thread set for root jobs that use the base
      workers.
    - Use one Rayon pool for all CPU work of the core. Build the global pool
      at process start with the size of the render pool, and let
      `ThreadWorkers` run on it. This bounds every Rayon user. Tests then
      cannot create render pools of different sizes in one process, and the
      render pool loses its independence from global Rayon settings.
  - The options check of 2026-11-17 rated two more directions weaker. A fork
    of `lightningcss` that loads imports in sequence also removes the
    parallel loads on the render pool. An import flattener of Mokly's own
    costs much more for the same bound.
  - A return of base roots to the shared render pool breaks the deadlock
    constraint above.
- **Task:**
  1. On a machine with 4 vCPUs, run a release build of Serve with Changes on
     a catalogue whose base side bundles stylesheet roots. The HTML and React
     fixtures from `scripts/large/` are examples.
     `tests/fixtures/large/README.md` describes them. The HTML fixture starts
     no sidecar, so only the React fixture runs the class-map pass.
     - Run `npm run build`.
     - Run
       `npm run fixture:large -- --variant html --areas 2 --screens 12 --rows 8 --root .context/large-html`.
     - Run the same command with `--variant react` and
       `--root .context/large-react`.
     - `npm run build` installs a debug binary.
       `npm run benchmark:large -- --root .context/large-html --scenario serve --sidecars 2`
       builds a release binary. It installs that binary in the host native
       package.
     - Start Serve with
       `npx mokly serve --config .context/large-html/mokly.config.json --debug-timings 2> .context/serve-timings.log`.
       Serve always runs Changes. It has no `--no-changes` flag: only `build`
       and `publish` define `no_changes`, at
       `crates/mokly-cli/src/grammar.rs:116` and `:142`. Lines 121 and 122 of
       `docs/protocol/mokly-changes.md` say that Serve never publishes the
       `disabled` status of Changes, because its configuration always has a
       base.
     - Start Serve on the React fixture in the same way, with
       `.context/large-react/mokly.config.json` and another log file.
     - The class-map pass also runs in `mokly build` and `mokly publish`.
       `npm run benchmark:large -- --root .context/large-react --scenario build --sidecars 2`
       builds the React fixture with Changes. It records the build time, the
       peak resident size of the core and the sidecars, and the timing
       records in `.context/large-react/.context/build-timings.json`.
  2. Run each measurement once with the default settings and once with
     `RAYON_NUM_THREADS=1`. The second run bounds only the global Rayon pool.
  3. In each Serve run, record the `--debug-timings` records, the thread count
     of the core process, and its peak resident size. Note whether the thread
     count rises when base stylesheet roots bundle.
     - The `pid` field of a `[mokly:timing]` record with the `role` `core`
       names the core process.
     - On Linux, `grep -E '^(Threads|VmHWM):' /proc/{pid}/status` prints the
       thread count and the peak resident size of that process.
     - Read the thread count while base roots bundle. Read the peak resident
       size before you stop Serve.
     - Each Changes classification also starts the second render pool, so
       the thread count also rises for that reason. Its threads have the same
       names as those of the first render pool. Compare the thread counts of
       the two runs at the same point instead.
  4. Compare the `changes.classify` durations, the `render.document`
     durations that overlap base bundling, and the peak resident sizes of the
     two Serve runs. For the build, compare the build times, the peak
     resident sizes, and the summed `css.bundle` durations of the two runs.
  5. Find from the call chain which threads run the bundles of each direct
     call site of the Background, including the closure and class-map batches
     in `bundle_styles::prepare` and stylesheet resource evaluation.
  6. If the default run is slower or uses more memory beyond run-to-run
     noise, write a decision from the candidate directions. Run the options
     check of the `implementation-review` skill over it before any code
     change.
  7. Apply the decision test of the `decisions-and-findings` skill to any
     change of pool behaviour.
- **Impact if no action:** Nobody learns whether off-pool bundles slow Serve,
  `mokly build`, and `mokly publish`, or raise their peak memory on small
  machines. A later pool change would then rest on a guess.
- **Needs:** A machine with 4 vCPUs and a release build of Mokly. The task
  needs no deployed change and no credentials.
- **Done when:** One recorded measurement on 4 vCPUs compares the two runs of
  Serve and of the build.
  With no harm, a branch deletes this item and gives the numbers in its
  commit message. With harm, a decision with its options check replaces this
  item.
- **Related:**
  - `plans/follow-ups/background-base-render-pool.md` gives Serve's
    background base work its own render pool. Both items come from the same
    admission gate. One candidate direction depends on that item, and its pool
    would also hold the base bundle loads.
  - `plans/follow-ups/native-html-head-usage-overhead.md` shares evidence: its
    2026-11-20 profile saw four Rayon threads outside the render pool,
    possibly this global pool.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets` onto a shared helper. The helper must keep each
    root inside the render pool, which this item depends on.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: its option
    B removes the serial `stylesheets` default that `SerialStylesheets` uses,
    and gives that struct an explicit serial body.
  - `plans/follow-ups/eager-base-competes-with-head-usage.md` shares a cost:
    eager base preparation can bundle base roots on the global Rayon pool
    during the head usage pass.
  - `plans/follow-ups/class-map-path-chosen-by-caller.md`: the same code. Its
    options C and E move the class-map pointers of this item, and its option
    D deletes the scoped threads of `CachedStylesheets::parallel_maps` that
    this item measures.
  - `plans/follow-ups/postcss-request-order-varies.md`: the same code. It
    cites `ThreadWorkers::stylesheets`, the pass of graph preparation that
    the Background here describes. Its option B makes the roots of one
    PostCSS context wait in that pass for root order.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: the same
    code, `SerialStylesheets`, the stylesheet root jobs, and the compile in
    `Session::resource`. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-rebuild-cache-insert-untested.md`: the same
    call, the compile of `Session::resource` at
    `crates/mokly-graph/src/evaluation.rs:36`. That item tests the render
    cache insert after it. Neither item waits for the other.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: the same
    compilations. Step 5 here finds which threads run the bundles in
    `bundle_styles::prepare`, `class_maps`, and stylesheet resource
    evaluation. That item's options A to F each remove some graph preparation
    compilations. Options A and F also remove some base class-map compilations.
    Neither item waits for the other.
  - [closure-root-compiles-twice-in-batch.md](./closure-root-compiles-twice-in-batch.md):
    a weak link, the same batch threads. Its option A takes one compile of
    each renderer or preview root with a kept compilation off the scoped
    threads of `class_maps`. Step 5 here traces those threads. Neither item
    waits for the other.
  - `plans/follow-ups/validation-identity-holds-input-lock.md`: the same call,
    the compile of stylesheet resource evaluation at
    `crates/mokly-graph/src/evaluation.rs:36`. Its possible self-deadlock comes
    from `lightningcss` import loads on a render worker, which can run another
    job while they wait. Two candidate directions here move more bundles onto
    the render pool, so they must keep that risk out. Neither item waits for
    the other.
  - `plans/follow-ups/coalesce-document-composition.md`: the same code,
    `CachedStylesheets::bundle` in `crates/mokly-render/src/stylesheet_cache.rs`.
    The cold closure compile and the class-map batch call `compile` directly.
    The other call sites use `bundle`.
    Its options C and D make concurrent misses of one root wait for one
    compile, so fewer `lightningcss` runs repeat. Neither item waits for the
    other.
  - `plans/follow-ups/closure-read-items-stale-facts.md`: it records facts of
    this item. It asks to name the `lightningcss` bundler of the Vite path,
    `delivery::bundle` at `crates/mokly-css/src/compiler.rs:111`, in the Vite
    bullet of **Background**. Neither item waits for the other.
