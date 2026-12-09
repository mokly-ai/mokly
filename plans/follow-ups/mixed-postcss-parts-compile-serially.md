# Plain roots compile serially beside PostCSS parts

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from Milestone 9 of `plans/config-parts.md` on the
  branch `calummoore/mokly-config-parts-jx9q`, commits `433b8bc09` to
  `7b560eff8`.
- **Location:** `stylesheets::attempt` at
  `crates/mokly-render/src/stylesheets.rs:57-63`, `:68`, and `:78-107`.
  `CapturingCompiler::deferred` at
  `crates/mokly-render/src/stylesheet_compiler.rs:76-79`, and the processor
  choice of `CapturingCompiler::compile_with` at `:153-158`.
  `ClassMapCompiler::class_maps` at
  `crates/mokly-render/src/stylesheet_class_maps.rs:27-54`,
  `closure_bundle` at `:59-77`, and `parallel_maps` at `:81-128`. The
  closure step of `prepare_roots` at
  `crates/mokly-render/src/bundle_style_roots.rs:72-73`. The call at
  `crates/mokly-render/src/bundle_styles.rs:185-186`. The `postcss` scenario
  of the test
  `nonempty_stores_live_heads_postcss_duplicate_keys_and_one_worker_stay_serial`
  at `crates/mokly-render/src/_tests_/class_maps/fallback_tests.rs:15`. The
  class-map paragraph at `crates/mokly-render/README.md:183` and the
  `stylesheet_class_maps.rs` entry at `:655-657`.
- **Reason:** The output is correct and nobody measured the cost, so the
  work needs a timed build before any change of the batch path.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Part and owner part:** a part is one entry of the `parts` array of a
    Mokly configuration, and each part can name its own PostCSS module in
    its `postcss` setting. Every stylesheet root has one owner part: an
    entry module or a stories file root takes its own part, and a renderer,
    preview, or linked stylesheet takes the owner of the parts that link it
    (`crates/mokly-render/src/postcss_owners.rs:19-24`).
    `StylesheetRoot::postcss` in `crates/mokly-css/src/types.rs:30` holds
    the module of the owner part, or `None` when that part names no module.
  - **PostCSS context:** the one `PostCss` value that `stylesheets::attempt`
    builds for a stylesheet attempt when any part names a module. It sends
    one sidecar request at a time (`crates/mokly-render/src/postcss_turns.rs:1`).
  - **Cold attempt:** the `CachedStylesheets` of a `StylesheetAttempt`
    (`crates/mokly-render/src/stylesheets.rs:25-30`), the stylesheet bundler
    of one side's preparation, while its attempt-local and shared stores are
    empty and no Serve head store is live.
  - **Class-map pass and batch:** the pass is
    `ClassMapCompiler::class_maps`, which compiles the stylesheet roots of a
    preparation to collect their CSS Module class maps. The batch is
    `parallel_maps`, which compiles the roots of a cold attempt in chunks on
    up to four scoped threads and commits the results in root order.
  - **Plain-CSS fork:** the `DeferredCompiler` that
    `RootCompiler::deferred` gives. It compiles one root with a
    `BufferedUsage`, which holds the dependency usage of the root, the
    record of the package files that it read, until the batch replays it in
    root order.
- **Background:**
  - `stylesheets::attempt` collects the PostCSS modules of all parts at
    `stylesheets.rs:57-63`. When the compiler is Mokly, not Vite, and that
    set is not empty, it builds the PostCSS context at `:78-107`, and
    `CapturingCompiler` holds it in its `postcss` field. A design call of
    2026-12-03 on the configuration parts change chose one PostCSS context
    for each attempt, whose `processCss` requests name the module of the
    owner part of each root. The sidecar keeps a prepared child for each
    pair of context and module, so each module starts warm.
  - Since commit `c67aa704c`, each root takes the module of its owner part.
    `compile_with` at `stylesheet_compiler.rs:153-158` uses PostCSS only
    when the attempt has a context and the root has a module. A root without
    a module uses `IdentityProcessor`. Before that commit the attempt had one
    module, the module of the first part that named one, and every root
    used it.
  - `CapturingCompiler::deferred` at `stylesheet_compiler.rs:76-79` returns
    `None` when the attempt has a context. It takes no root. `class_maps`
    at `stylesheet_class_maps.rs:39-41` asks for a fork for each root and
    runs the batch only when every root gets one. So one context makes the
    whole pass serial.
  - Before the pass, `prepare_roots` compiles each renderer and preview
    root through `closure_bundle` (`bundle_style_roots.rs:72-73`). With a
    fork, `closure_bundle` keeps the compilation outside the stores. With no
    fork, it calls `bundle` (`stylesheet_class_maps.rs:63-64`), which
    commits a record to the stores. Then `class_maps` finds stores that are
    not empty and runs serially.
  - The README paragraph at line 183 says that the batch compiles "cold
    plain-CSS roots". The entry at lines 655 to 657 says that `class_maps` keeps
    serial preparation for PostCSS. No protocol doc states the batch rule.
  - Graph preparation is not affected. Its root jobs,
    `StylesheetWorker::stylesheet` in
    `crates/mokly-graph/src/stylesheet_jobs.rs:16`, run on the render pool in
    parallel through `ThreadWorkers::stylesheets` at
    `crates/mokly-graph/src/workers.rs:232`.
- **Problem:** In a configuration whose parts mix roots with and without a
  PostCSS module, the class-map pass compiles the roots without a module one
  at a time, although they need no PostCSS. `CapturingCompiler::deferred`
  gives no fork for them because the attempt has a context
  (`stylesheet_compiler.rs:77`). Nobody measured the extra time.
- **Impact if no action:** A cold build or Serve start of such a catalogue
  compiles its plain roots on one thread in the class-map pass, where a
  catalogue with no module uses up to four. The output stays correct.
- **Root question:** Should the class-map pass compile the roots without a
  PostCSS module in parallel when other roots of the attempt have one?
- **Options:**
  - **A.** Change nothing. Mixed catalogues keep a serial class-map pass.
    Add "and every root of an attempt with a PostCSS context" to the README
    paragraph at line 183, so that it names the rule. Effort: Small.
  - **B.** Give a plain-CSS fork for each root without a module:
    - `RootCompiler::deferred` takes the root. `CapturingCompiler` gives a
      fork when `root.postcss` is `None`, also when the attempt has a
      context.
    - `class_maps` splits the roots into runs. A run of roots with forks
      compiles in the batch. A root with a module compiles on the calling
      thread at its position, after the batch replayed the usage of each
      earlier root. Its PostCSS reads apply usage at once, so the usage
      keeps root order.
    - The batch holds the shared-store guard from
      `stylesheet_class_maps.rs:32` through each `commit` at `:122`. A
      PostCSS record has private context reads, so `Record::new` calls
      `CachedStylesheets::context`
      (`crates/mokly-render/src/stylesheet_record.rs:150-151`), which locks
      the shared store again (`crates/mokly-render/src/stylesheet_cache.rs:147`).
      So B must compile and commit a root with a module outside that guard,
      or the pass deadlocks.
    - `closure_bundle` uses the fork for a closure root without a module. For
      a closure root with a module, it compiles on the attempt's compiler and
      keeps the compilation in `closure_compilations`, as it does for a fork,
      instead of `bundle`. Otherwise that root commits a record and the pass
      stays serial.
    - Today the `postcss` scenario of the test refuses a fork for every root,
      and its roots have `postcss: None`
      (`crates/mokly-render/src/_tests_/class_maps/support.rs:160-172`).
      Change it to roots with a module. Add a test for a mixed pass: the
      roots without a module compile on workers, the root with a module
      compiles on the calling thread, and maps, records, and usage follow
      root order. Add a test for a renderer closure root with a module.
      Update the two README passages.
    - Cost: it changes the batch loop that
      `plans/follow-ups/closure-root-compiles-twice-in-batch.md` also
      changes, and the usage replay. Effort: Medium.
  - **C.** Measure first. Then apply B or A from the result:
    - Run `npm run build`. Make a configuration with two parts, as
      `docs/protocol/mokly-configuration-parts.md` defines them. One part
      names a PostCSS module, as `examples/basic/mokly.config.json` does,
      and has a few stylesheets. The other part names no module and has at
      least 50 entry modules or stories files that import CSS, some of them
      CSS Modules.
    - On Linux, build it three times with
      `npx mokly build --config {config} --out {new folder} --debug-timings`,
      each time with a new `XDG_CACHE_HOME` folder, so that the cache is
      empty.
    - `--debug-timings` writes `[mokly:timing]` JSON records to standard
      error, with the fields `stage`, `event`, `id`, `parentId`,
      `elapsedMs`, and `durationMs` (`docs/protocol/mokly-timings.md`). Each
      compile of a root has one `css.bundle` span. The class-map pass runs
      inside the first `catalogue.validate` span, so its `css.bundle` spans
      have that span's `id` as `parentId`. A root with a module has a nested
      `css.postcss` span.
    - Sum the `durationMs` of the `css.bundle` spans of the pass that have no
      nested `css.postcss` span. These roots compile serially, so the sum is
      their wall time. On four workers, B saves at most three quarters of it.
    - When three quarters of the mean sum is larger than the spread of the
      total build time over the three builds, apply B. Otherwise apply A and
      delete this item.
    - Effort: Small for the measurement. Then Medium for B or Small for A.
- **Left out:**
  - Parallel compile of every root, PostCSS roots included. The context
    sends one sidecar request at a time, so those roots would wait for their
    turn, and the batch would need a second usage path for PostCSS reads.
  - One PostCSS context for each part, with forks for each. It reverses
    the design call of 2026-12-03, one PostCSS context for each attempt,
    for no gain on the plain roots.
- **Wider fix:** B. A fork for each root makes the batch rule depend on the
  root, not on the attempt, so a later per-root setting cannot make plain
  roots serial again.
- **Previous examples:** `stylesheets::attempt` at `stylesheets.rs:68` puts
  the source root in the key settings of every root when any part names a
  module, the roots without a module included. It is the same class, an
  attempt-wide choice for a per-root setting, and it costs only key
  precision, not time.
- **Related:**
  - `plans/follow-ups/closure-root-compiles-twice-in-batch.md`: its option A
    changes `parallel_maps`, the same loop that B changes here. The items
    share no fix and neither waits for the other, but the second change
    must keep the rules of the first.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: it
    changes `class_maps`, `closure_bundle`, and `commit`. Its hand-off of the
    class-map bundles must cover both kinds of run that B makes.
  - `plans/follow-ups/closure-read-items-stale-facts.md`: it states the fork
    rule of `stylesheet_compiler.rs:76-79`, which B changes. Correct that
    item when B lands.
  - `plans/follow-ups/css-bundling-global-pool.md`: it names the
    `parallel_maps` threads and the fork rule, and it also sums
    `css.bundle` durations. One timed run can serve both items.
  - `plans/follow-ups/postcss-source-handoff.md`: its option C removes
    `PostCss::for_root`, which the processor choice that B copies calls.
  - `plans/follow-ups/basic-stylesheet-chain.md`: its options change the
    one-request-at-a-time rule of the context. **Left out** above depends on
    that rule.
  - `plans/follow-ups/serve-keeps-stale-dependency-usage.md`: it changes
    `BufferedUsage::replay` and the PostCSS usage writers, which B puts in
    root order.
- **Recommendation:** C. The cost is unknown, and B adds a mixed path to
  the ordered usage replay and the shared-store guard, so a timed build
  should show a gain first.
- **Action:** fix after merge, apply C, because it decides between A and B
  from a measured result and changes no requirement.
