# Closure roots compile twice in the class-map batch

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from review round 1 of the branch
  `calummoore/conductive-recover-the-storybook-merge-s-7o3q`: option E of
  finding 1, which was its wider fix.
- **Location:** `ClassMapCompiler::class_maps` at
  `crates/mokly-render/src/stylesheet_class_maps.rs:27-53`,
  `ClassMapCompiler::closure_bundle` at `:58-76`, and `parallel_maps` at
  `:80-127`. The `closure_compilations` field of `CachedStylesheets` at
  `crates/mokly-render/src/stylesheet_cache.rs:36`, and its
  `StylesheetBundler::bundle` at `:190-208`. The type of that field,
  `ClosureCompilations` at `crates/mokly-render/src/stylesheet_closures.rs:9-61`,
  with its methods `keep` and `take`. `CachedStylesheets::commit` in
  `crates/mokly-render/src/stylesheet_commit.rs:21-41`, which drops the kept
  compilation at line 27. The test
  `a_renderer_closure_keeps_the_cold_head_batch_parallel` at
  `crates/mokly-render/src/_tests_/class_maps/renderer_tests.rs:83`, and the
  test `serial_class_maps_recompile_closures_that_exceed_the_byte_limit` at
  `crates/mokly-render/src/_tests_/class_maps/closure_limit_tests.rs:12`. The
  class-map paragraph, which starts "Head class-map preparation compiles cold
  plain-CSS roots", at `crates/mokly-render/README.md:172-197`.
- **Reason:** Option A changes the batch path that the official E2B check of
  that branch measured, and on 2026-12-03 the performance orchestrator, for
  Cal, kept that path for the branch.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Closure root:** a stylesheet root whose closure later roots exclude:
    the renderer, or a Storybook preview.
  - **Closure:** the stylesheets of a root's bundle, with every nested
    `@import`.
  - **Stylesheet attempt:** a `CachedStylesheets`, the stylesheet bundler of
    one side's preparation. It has an attempt-local store in front of the
    shared store of its runtime. A cold attempt has two empty stores and no
    live head store.
  - **Class-map batch:** `parallel_maps`, which compiles cold plain-CSS roots
    in chunks on up to four scoped threads and commits the results in root
    order.
  - **Kept compilation:** the compilation of a closure root that
    `closure_bundle` keeps by root key in `closure_compilations`, outside the
    stores, when it fits under the byte cap. `CachedStylesheets::bundle`
    takes it on a serial path, and `commit` drops it otherwise.
- **Background:**
  - The section "Roots, Collection And Deduplication" of
    `docs/protocol/mokly-imported-styles.md` says that each preview or entry
    root drops every file of the renderer's closure, at every depth of its
    `@import` tree. Each stories file root also drops every file of its
    preview's closure. So `prepare_roots` in
    `crates/mokly-render/src/bundle_style_roots.rs:23-77` compiles each
    closure root first, through `stylesheet_closure` at `:79-96`, before the
    class maps of the other roots.
  - `ClassMapCompiler::class_maps` runs the class-map batch only when the
    attempt is cold, each root has a unique key, and the compiler of the
    attempt gives a plain-CSS fork for each root. A PostCSS or Vite attempt
    gives no fork. The batch also needs at least two roots and two available
    workers. The worker count is the smallest of the available parallelism,
    four, and the root count. Other cases use serial preparation, which calls
    `CachedStylesheets::bundle` for each root.
  - While the attempt is cold and its compiler gives a plain-CSS fork,
    `closure_bundle` compiles a closure root on that fork, inside the
    `css.bundle` span. It applies the fork's dependency usage at once. It
    keeps the compilation by root key, outside the stores, so the batch still
    finds empty stores. Other attempts, a cold PostCSS or Vite attempt
    included, bundle the closure root through the stores.
  - On 2026-12-03 the performance orchestrator, for Cal, chose a fix of the
    serial paths for the branch above, and commit `e6a4e3b5c` applied it.
    Serial preparation commits the kept compilation instead of compiling the
    root again, and `commit` drops the kept compilation of its key. The
    orchestrator asked to record, as this item, the wider fix that also covers
    the batch.
  - On the same day the orchestrator, for Cal, also approved a byte cap on
    the kept compilations, at the limit of the stylesheet stores of the
    attempt, 64 MiB by default, and commit `a0a7d35b5` applied it
    (`ClosureCompilations` in `crates/mokly-render/src/stylesheet_closures.rs`).
    A compilation that does not fit under the cap is never kept:
    `closure_bundle` keeps nothing and commits nothing for it, and a serial
    pass then compiles that root again. Option A below therefore still
    compiles a closure root on a worker when the cap kept nothing for it.
  - The official E2B check of 2026-12-03 measured that branch at `0b8de6e33`,
    before that serial fix, against `main` at `807aaedcc`. It ran three pairs of
    whole builds on `mokly-build-v11`, the E2B template that runs Mokly Cloud
    builds. The build was 21 s, 6.7%, shorter on the mean, each pair was
    shorter, and the output was equal. On that branch, the head validation of
    the Conductive pull request #709 catalogue compiles its 632 roots in the
    class-map batch, four at a time.
  - The branch `calummoore/conductive-serial-work-in-base-prepare-m8mn`, not
    on `main` on 2026-12-03, keeps `parallel_maps` for the head. It removes
    the head-store check from `class_maps`.
  - The kept compilation serves only the class-map pass. Graph preparation
    reads each closure root again on the same attempt: through
    `prepare_roots`, which the `graph` method in
    `crates/mokly-render/src/graph.rs` calls, and through its root job,
    `StylesheetWorker::stylesheet` in
    `crates/mokly-graph/src/stylesheet_jobs.rs`. By then the class-map pass
    has committed the root, so both reads go through the 64 MiB stylesheet
    stores of the attempt. A root whose record the stores no longer hold
    compiles again, as `plans/follow-ups/graph-preparation-compiles-roots-twice.md`
    records.
- **Problem:** The class-map batch compiles every root on a worker, the
  closure root included, although `closure_bundle` already compiled that
  root. `commit` then drops the kept compilation. The test
  `a_renderer_closure_keeps_the_cold_head_batch_parallel` asserts both
  compiles of the renderer: one on the calling thread and one on a batch
  worker. On #709 the renderer closure compile took 2 ms in a local timed
  build of `main` at `e7631becf`, and its copy in the batch runs beside three
  other roots.
- **Impact if no action:** Each cold head attempt that runs the batch keeps
  one extra compile of each closure root. A larger plain-CSS renderer or
  preview stylesheet makes that compile cost more.
- **Root question:** How can the class-map pass of a cold head attempt
  compile each closure root once when the batch runs?
- **Options:**
  - **A.** `parallel_maps` commits a kept compilation in root order instead of
    compiling that root on a worker:
    - The workers compile only the other roots. The maps, records,
      observations, watch inputs, and dependency usage keep their root
      order. A failed chunk still discards the dependency usage and the
      records of the roots after the failing root.
    - The dependency usage of the kept compilation already applied when
      `closure_bundle` compiled it.
    - The batch holds the guard of the shared store while it calls `commit`,
      and `commit` locks `closure_compilations`. So no code may lock the
      shared store while it holds `closure_compilations`.
    - Change the test `a_renderer_closure_keeps_the_cold_head_batch_parallel`
      to assert one compile of the renderer, on the calling thread. Update
      the class-map paragraph of `crates/mokly-render/README.md`.
    - Cost: it changes the batch loop that the branch
      `calummoore/conductive-serial-work-in-base-prepare-m8mn` keeps for the
      head, and the path that the official E2B check measured, so it needs
      its own timed check.
    - With the serial fix alone, the closure compile has its own `css.bundle`
      span. A local timed build of the branch with that fix, on 2026-12-03,
      had 633 `css.bundle` spans in the head validation of #709 for its 632
      roots, at a peak concurrency of 4. `main` at `68a6f6904` had 632 at a
      peak of 1.
    - The timed check builds the catalogue of pull request #709 of
      `Firna-AI/conductive`, at its head `fa86dd8b1`, once with the change and
      once with `main`. Each build runs
      `mokly build --config mokly.config.json --base 9d94cdcc --debug-timings`
      on a machine with 4 cores, with no earlier output and an empty cache
      directory. On Linux, `XDG_CACHE_HOME` set to a new directory gives the
      empty cache.
    - To build the checkout with a local Mokly, copy the built `dist` folder
      of `@mokly/mokly` into `node_modules/@mokly/mokly/dist` of the checkout,
      and the native binary into
      `node_modules/@mokly/native-linux-x64-gnu/bin/mokly`. Then set the
      `version` field of both `package.json` files to the output of that
      binary's `--version`, so that the binary and the sidecar report one
      version. The binary rejects a sidecar of another version.
    - `--debug-timings` writes `[mokly:timing]` JSON records to standard
      error. The head validation is the first `catalogue.validate` span.
      Count the `css.bundle` spans whose `parentId` is its `id`: the target
      is 632. Their peak concurrency is the largest number of them that are
      open at one time, from their `start` and `end` records, where an `end`
      counts before a `start` at the same `elapsedMs`: the target is four.
      Then compare the two output directories byte for byte, for example with
      `diff -r`.
    - Effort: Medium.
  - **B.** Change nothing. The extra compile stays, 2 ms for the renderer on
    #709. Effort: Small.
- **Left out:**
  - An `@import` walk that reads each closure without a compile. It makes a
    second closure path that must agree with the compiler.
  - A new batch interface that takes a precompiled closure root. A is better
    on every point, because it uses the kept compilation of the serial fix
    and keeps the interface.
  - One dependency-aware queue for both preparation stages. It is Large, and
    it reaches both preparation schedulers to remove the same compile.
  - No closure compile in `closure_bundle`, with the closure taken from the
    batch. It fails the protocol rule above, because `prepare_roots` needs
    each closure to set the exclusions of the later roots before the batch
    starts.
- **Wider fix:** A. While the attempt keeps the compilation, it then serves
  the class-map pass of the root, serial or batch, so no change of the
  fallback rules brings a second compile back into that pass. `commit` ends
  the hand-off: graph preparation reads the root again through the stores.
- **Previous examples:**
  - Commit `2772ccd6a` of the branch above made `closure_bundle` compile on a
    fork and drop the compilation, so each serial fallback compiled the
    closure root a second time. Commit `e6a4e3b5c` removed that second
    compile with the kept compilation.
  - [graph-preparation-compiles-roots-twice.md](./graph-preparation-compiles-roots-twice.md):
    graph preparation compiles each stylesheet root again after the class-map
    pass.
  - `plans/follow-ups/coalesce-document-composition.md`: concurrent misses of
    one stylesheet root can bundle that root more than once.
- **Related:**
  - [graph-preparation-compiles-roots-twice.md](./graph-preparation-compiles-roots-twice.md):
    the same class, a stylesheet root that compiles twice in one pipeline, and
    the same code. Its options C, D, and E hand the bundles of the class-map
    pass to graph preparation inside one attempt, and D and E keep each
    bundle in `CachedStylesheets::commit`, which drops the kept compilation
    here. The two items share no fix: A here removes one compile of each
    closure root inside the class-map pass, and that item removes the second
    compile of every root in graph preparation. A change of `commit` for
    either item must keep the rule of the other. Neither item waits for the
    other.
  - [css-bundling-global-pool.md](./css-bundling-global-pool.md): a weak link,
    the same batch threads. Step 5 of its task finds which threads run the
    bundles of `class_maps`. A here takes one compile of each closure root off
    those scoped threads. Neither item waits for the other.
  - [stylesheet-delivery-record.md](./stylesheet-delivery-record.md): a weak
    link, the same closure path. `stylesheet_closure` in
    `crates/mokly-render/src/bundle_style_roots.rs:79-96` builds the drop set
    of the later roots from the bundle that `closure_bundle` returns. A here
    commits that kept compilation in the batch. Option A there adds a
    delivery record to that bundle. Neither item waits for the other.
  - [shared-preview-css-per-folder.md](./shared-preview-css-per-folder.md): a
    weak link, the same code. Its option C adds a preview root for each later
    folder that shares a preview file, and `prepare_roots` reads the closure
    of each preview root through `closure_bundle`. Those roots come from the
    Vite adapter, whose attempts never run the batch, so A here removes no
    compile of theirs. Neither item waits for the other.
  - [storybook-merge-small-costs.md](./storybook-merge-small-costs.md): a weak
    link, the same closure path. Its **Left out** names the renderer closure
    that `prepare_roots` adds to the `excluded` set of each root, the closure
    whose compile A here changes in the class-map pass. Neither item waits
    for the other.
  - [coalesce-document-composition.md](./coalesce-document-composition.md):
    the same code. On a miss, `StylesheetBundler::bundle` first takes the
    kept compilation here, and options C and D there coalesce the misses of
    the same call. A change of `bundle` for either item must keep the rule
    of the other. Neither item waits for the other.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    a weak link, the same code. Its option B records in
    `graph-preparation-compiles-roots-twice.md` that option D there could
    reuse `ClosureCompilations`, whose kept compilations A here commits in the
    batch. Neither item waits for the other.
- **Recommendation:** A. The class-map pass of a cold head attempt then
  compiles each closure root once while the attempt keeps the compilation,
  and its timed check guards the batch path that the E2B check measured.
- **Action:** fix after merge, apply A, because it changes the batch loop that
  the branch `calummoore/conductive-serial-work-in-base-prepare-m8mn` keeps for
  the head and the path that the official E2B check measured, so it needs its
  own timed check.
