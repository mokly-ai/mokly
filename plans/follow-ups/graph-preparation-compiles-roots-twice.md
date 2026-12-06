# Graph preparation compiles each stylesheet root again

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, the
  stylesheet-compilations branch, decision 3 of its plan. On 2026-12-03 the
  performance orchestrator, for Cal, chose to keep this work out of the
  stylesheet-compilations branch and to record it in the store-thrash item of
  the serial-work branch, `calummoore/conductive-serial-work-in-base-prepare-m8mn`,
  after the serial-work branch merges. The plan was deleted before the
  serial-work branch merged, so this item records it. The recommendation
  behind that choice: a hand-off needs a memory design first, and the capture
  compilations, which the stylesheet-compilations branch removed, were three
  quarters of the repeated work. On 2026-12-06 the item
  `stylesheet-cache-thrash.md` of the serial-work branch merged into this
  item. Its option D, a trace of the capture closure compilations, stayed
  out. So did its whole-build counts, which included those compilations. The
  kept stylesheet text of #684 removed those compilations.
- **Location:** `crates/mokly-graph/src/graph.rs:122` and
  `crates/mokly-graph/src/stylesheet_jobs.rs:15-23` (graph preparation and its
  root jobs), `crates/mokly-render/src/graph.rs:82`, `:93`, `:133-145`,
  `:151-153`, `:228`, and `:284` (the attempt of graph preparation),
  `crates/mokly-render/src/bundle.rs:91-92`, `:104`, and `:146`,
  `crates/mokly-render/src/bundle_styles.rs:116-229` (`local_input_digest`,
  `prepare`, and `fill_uncovered`),
  `crates/mokly-render/src/bundle_class_maps.rs:25` (`roots`) and `:59`
  (`ClassMapWorker`),
  `crates/mokly-render/src/stylesheet_class_maps.rs:26-53`
  (`ClassMapCompiler::class_maps`), `:58-76` (`closure_bundle`), and `:121`
  (the batch `commit` call of `parallel_maps`),
  `crates/mokly-render/src/stylesheet_cache.rs:81-116`
  (`CachedStylesheets::lookup`), `:178` (the `css.bundle` span of
  `CachedStylesheets::compile`), and `:189-209` (`CachedStylesheets::bundle`),
  `crates/mokly-render/src/runtime.rs:204`,
  `crates/mokly-render/src/stylesheet_closures.rs:30-48` (the kept compilations),
  `crates/mokly-render/src/stylesheet_commit.rs:16-41` (`CachedStylesheets::key`
  and `CachedStylesheets::commit`),
  `crates/mokly-render/src/stylesheet_store.rs:31-34` (`Miss::as_str`),
  `:52-53` (`StylesheetCache::default`), `:130-155`
  (`StylesheetCache::insert`), and `:196-205` (`StylesheetCache::evict`),
  `crates/mokly-render/src/stylesheet_record.rs:34`,
  `crates/mokly-render/src/stylesheet_weight.rs:66`, and
  `crates/mokly-render/src/stylesheets.rs:50-63`.
- **Reason:** Each option needs its own memory design and measurement, and the
  decision of 2026-12-03 kept this work out of the stylesheet-compilations
  branch.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Stylesheet root:** one stylesheet bundle that Mokly compiles with
    `lightningcss` and delivers, a `StylesheetRoot` in
    `crates/mokly-css/src/types.rs`.
  - **Stylesheet record:** a `Record` in
    `crates/mokly-render/src/stylesheet_record.rs`, which keeps a compiled
    `Bundle`, its input stamps, and its read evidence for a later lookup.
  - **Stylesheet store:** a `StylesheetCache` of at most 64 MiB of records.
    Each stylesheet attempt, the bundler of one side's preparation, has a local
    store in front of a shared store, and a base attempt also reads the head store.
  - **Class-map pass:** the part of `catalogue.validate` that compiles every
    stylesheet root of a side for its CSS module class names,
    `bundle_styles::prepare` in `crates/mokly-render/src/bundle_styles.rs`.
  - **`mokly-build-v11`:** the E2B sandbox template that runs Mokly Cloud
    builds, with 4 vCPU.
- **Background:**
  - `describe` makes the stylesheet attempt of a side and calls `prepare`, at
    `crates/mokly-render/src/bundle.rs:91-104`. Outside the Vite adapter, `prepare` calls
    `bundle_class_maps::roots` at `bundle_styles.rs:178`, which calls `ClassMapCompiler::class_maps`
    only for a head attempt. A base attempt runs `ClassMapWorker` on the caller with a PostCSS
    context, and through `RenderWorkers::stylesheets` for plain CSS. Under the Vite adapter,
    `prepare` bundles each root at `:172`. Then `fill_uncovered`, at `:196-229`, bundles each `.module.css` file that no root covered.
  - Both class-map paths commit each record through `CachedStylesheets::commit`
    to the local store and offer shareable records to the shared store.
    `parallel_maps` calls it at `stylesheet_class_maps.rs:121`. The serial
    path calls it through `CachedStylesheets::bundle` at
    `stylesheet_cache.rs:207`. The batch has no live-head condition. Its check
    of empty shared and local stores and distinct keys is at `stylesheet_class_maps.rs:34-36`.
  - Since #698, cold plain-CSS renderer and preview closures can keep their
    compilations outside the two stores under a separate byte budget. This
    lets the batch start after closure preparation. The serial path can take
    a kept compilation at `stylesheet_cache.rs:196-207`. The parallel batch
    compiles the root on a worker and `commit` drops the kept compilation at
    `stylesheet_commit.rs:27`. Graph preparation then uses the ordinary
    stores to look up the committed record.
  - Graph preparation takes the same attempt for that CSS context, at
    `crates/mokly-render/src/graph.rs:133-145`, and bundles through it, at
    `:284`, from the root jobs of `crates/mokly-graph/src/graph.rs:122`. It ends
    when `graph.prepare` returns, at `crates/mokly-render/src/graph.rs:82`.
    Under the Vite adapter, `local_input_digest` first bundles each local root
    on the same attempt, at `:151-153`.
  - `CachedStylesheets::lookup` checks the local store first at
    `stylesheet_cache.rs:81-84`. A local record came from an earlier
    validated lookup or from this attempt's own commit. Shared and head
    records must pass the stamp check against the attempt's tree at
    `stylesheet_cache.rs:92-113`.
  - When a new record does not fit the 64 MiB of a store, `insert` calls
    `evict`, which removes every record and context entry and remembers each
    key as `evicted`. The record charge doubles the counted bundle bytes, at
    `stylesheet_weight.rs:66`.
  - Each compilation opens a `css.bundle` span, on `CachedStylesheets::compile`
    at `stylesheet_cache.rs:178`.
    Its `cache` field names why no store served the root, such as `no-record`
    or `evicted`, from `Miss::as_str` at `stylesheet_store.rs:31-34`.
  - A key is the settings of the attempt and the root, in
    `CachedStylesheets::key` at `stylesheet_commit.rs:16-18`. The settings
    hold the physical source root only with a PostCSS module or the Vite
    adapter, at `stylesheets.rs:54` and `:59-63`. Only a preparation on that
    root can reuse such a record, as the rule that starts "A PostCSS record
    comes from a configuration with a PostCSS module" says, at
    `crates/mokly-render/README.md:277-281`.
  - Measurement: a `mokly build --config mokly.config.json --base 9d94cdcc` of
    the catalogue of pull request #709 of `Firna-AI/conductive`, at its head
    `fa86dd8b1`, on 2026-12-03, on a computer with 4 vCPU, with
    `--debug-timings`. It started with an empty cache directory and no earlier
    output. It ran `main` at `45518b4f1` with extra trace events that count the
    compilations by phase, in a build that nobody committed. It took 338.2 s
    and 844 s of unit CPU.
  - That catalogue has no PostCSS module. In that build, the head class-map
    pass ran the parallel batch, and the base ran serially with head-store
    lookups. It compiled 632 head roots in 12.0 s summed and 629 base roots in
    10.1 s, all `no-record`. Graph preparation then compiled 632 head roots in
    8.9 s and 629 base roots in 9.8 s, all `evicted`: 1,261 compilations and
    18.7 s summed.
  - The settings of a key are the same for every root of an attempt, and the
    base reused head records 10 times in that build. So the base keys equal the
    head keys there. The base reused only 10, because the head store had wiped
    its records.
  - The class-map pass fills each store with 632 records. At the mean charge of about 762 KB,
    one store holds about 88 records. Graph preparation reads the roots in the same order, so
    two uses of one root are about 600 other roots apart, and almost no record is left.
  - The serial-work branch measured 1,264 records on 2026-12-03, on `main` at `56c586ed0`.
    Their charge had a mean of 761,532 bytes and a median of 652,948 bytes. A mean record held
    80,955 bytes of output CSS, 101,472 bytes of input sources in 69 module files, 63,345 bytes
    of input stamps, and 35,311 bytes of core evidence. Its doubled bundle charge was 662,348
    bytes. The 632 head roots hold about 51 MB of output CSS, which that charge counts as about 102 MB.
  - On 4 render workers, 18.7 s summed fills about 4.7 s of wall time when all
    four stay busy. An estimate of 2026-12-03 gives about 6 s of a build on
    `mokly-build-v11`, with no recorded method. No pair measured it.
  - The stylesheet-compilations branch removed the 3,868 compilations of the
    two comparison captures of the same build with the kept stylesheet text:
    `StylesheetTexts` and `KeptStylesheet` in
    `crates/mokly-graph/src/stylesheet_text.rs`, under the rule of
    `docs/protocol/mokly-imported-styles-assets.md:174-192`.
  - Memory bars of the performance work of 2026-12-03, on paired runs against
    `main`: at most 2% more peak memory on the mean of the pairs, and at most
    200 MiB less lowest `MemAvailable` in any pair. No pair measured any option
    of this item. `MemAvailable` is the Linux estimate, in `/proc/meminfo`, of
    the memory that new work can use without swap. The lowest `MemAvailable`
    is its lowest value during a run.
  - Since 2026-12-03, a build with Changes runs in this order: the head
    class-map pass and graph preparation, the same two steps for the base,
    move pairing, the view pass, and the closing work
    (`docs/protocol/mokly-build-pass.md`). Move pairing joins a removed entry
    and an added entry of the same kind. The view pass reads, compares, and
    writes each view. Each slot reads the head first and the base second,
    with no base capture. The closing work writes the files that need every view.
    The comparison result keeps both generations until the closing writes end.
  - Before that date, the build captured each side after its preparation, and
    the lowest `MemAvailable` of a build occurred during the page writes.
    Nobody recorded when the peak or the lowest `MemAvailable` occurs in the
    new order.
  - Serve takes the same path. Its startup head preparation and each base
    preparation of its Changes run the class-map pass and then graph
    preparation on the same attempt (`crates/mokly-render/src/graph.rs:82-94`).
    Each runtime starts its own 64 MiB store
    (`crates/mokly-render/src/runtime.rs:204`). Nobody measured these
    compilations in Serve.
  - A new memory owner needs a bound: `docs/protocol/mokly-imported-styles-assets.md:191-192`
    rejected one without a bound, because every other memory owner of a build
    has one. `docs/protocol/mokly-sidecar-postcss.md:155-156` lets the graph
    keep no stylesheet bundle beyond the 64 MiB stylesheet cache bound.
  - `ClassMapWorker` in `crates/mokly-render/src/bundle_class_maps.rs`, which
    the serial-work branch adds, keeps only the `css_modules` of each bundle.
- **Problem:** Graph preparation can compile a stylesheet root again when
  the stores have evicted its class-map record. The measured #709 build
  recorded 1,261 such compilations and 18.7 s summed, all `evicted`.
- **Impact if no action:** Large catalogues still pay for repeated
  compilations. The measured #709 count is about 4.7 s of wall time on four
  busy render workers. Serve can repeat these compilations at startup too.
  Nobody measured them there.
- **Root question:** How does graph preparation reuse the class-map
  compilation of each root, with no more memory than `main`?
- **Options:**
  - **A.** Keep the records that fit, and reject a new record at the bound, in
    place of the full wipe of `evict`.
    - Gain: graph preparation finds the first class-map records, about 88 per
      side, so about 176 compilations go, about 2.6 s summed by the ratio of
      18.7 s to 1,261. Without a PostCSS module or the Vite adapter, the base
      can also reuse the head records that the head store keeps, up to about
      88 more, for roots whose inputs did not change.
    - Memory: the stores stay at their bound for the life of each side, so the
      extra memory lasts through the lowest `MemAvailable`. An estimate of
      2026-12-03 gives up to about 40 MB more there, with no recorded method,
      and it does not say per side or per build.
    - For the whole build, the serial-work branch measured 14% fewer
      compilations with this rule, on `main` at `56c586ed0`, while the capture
      compilations still ran.
    - Effort: Small.
  - **B.** Start graph preparation with the roots that the class-map pass left
    in the store, up to about 88 per side. The order of reads, records, and the
    first failure must stay as on `main`, so B needs its own ordering code.
    Gain: up to about 176 compilations, about 2.6 s summed. Memory: unchanged.
    Effort: Medium.
  - **C.** Hand the bundles of the class-map pass to graph preparation through
    the class-map code. Gain, memory, window, and protocol needs as D. The
    serial-work branch changes that code, and its `ClassMapWorker` drops all
    but the `css_modules`, so C must keep each bundle before that. Effort:
    Medium.
  - **D.** A hand-off of full bundles inside the attempt:
    `CachedStylesheets::commit` keeps each bundle of the class-map pass, and
    the `bundle` call of graph preparation in the same attempt takes it.
    - Start: only in the class-map pass. For example, `prepare` opens the
      hand-off before it compiles and closes it after `fill_uncovered`, and
      `commit` keeps a bundle only while it is open, so the commits of graph
      preparation stay out.
    - End: when `graph.prepare` returns, at `crates/mokly-render/src/graph.rs:82`,
      where a Serve head already calls `attempt.retire_used()`, at `:93`.
    - Under the Vite adapter, `local_input_digest` would take each local root
      first. D must serve both readers, or keep each bundle until the end.
    - `fill_uncovered` also bundles the uncovered `.module.css` files, which
      graph preparation never takes, so D must leave them out.
    - Gain: all 1,261 compilations, 18.7 s summed. No base reuse, because a
      hand-off lives inside one attempt.
    - Memory: about 137.6 MB per side or more, 632 × (80,955 + 101,472 +
      35,311) bytes of output CSS, input sources, and core evidence of a mean
      record. It lasts from the class-map pass to the end of graph preparation.
      That is before the view pass, or in a build without Changes before the
      head capture, the in-memory store of its rendered head views. The base
      window falls while the head generation stays alive.
    - Protocol: a hand-off is a new memory owner beyond the 64 MiB bound, so D
      needs a new bound in the protocol docs, which the user decides.
    - It changes `stylesheet_commit.rs` and `stylesheet_cache.rs`, where the
      serial-work branch changes only a doc comment.
    - Effort: Medium.
  - **E.** As D, but the hand-off keeps a compact form of each bundle:
    compressed CSS, input digests, and module maps. Memory: about 30 MB per
    side, of which about 12.3 MB is compressed CSS, the size of the kept text
    of that catalogue. No breakdown of the rest was recorded. It needs a change
    of the bundle type. Start, end, readers, gain, and protocol needs as D.
    Effort: Large.
  - **F.** Compact records: share the input files, the CSS module maps, the
    stamps, and the evidence of one file across the records of a store, charge
    each shared part once, and keep the CSS compressed.
    - Gain: graph preparation finds its records, so all 1,261 compilations go.
      Without a PostCSS module or the Vite adapter, the base also reuses the
      head records of unchanged roots, up to the 629 base class-map
      compilations.
    - Memory: an estimate of 2026-12-03, with no recorded method, gives about
      37 MB of real bytes for a compact store of that catalogue, and about
      70 MB under the doubled charge, more than 64 MiB. So every root fits only
      with a smaller charge, and the stores stay full for the life of each
      side, through the lowest `MemAvailable`.
    - The stamp and evidence types of `stylesheet_record.rs` change, and a
      stale record gives wrong output.
    - Before the kept stylesheet text, the same records would also have removed
      the capture compilations: 5,129 compilations, about 103 s summed, and an
      estimated 47 s of a build on `mokly-build-v11`. That 47 s included the
      41 s that two E2B pairs measured for the capture compilations.
    - Effort: Large.
- **Left out:**
  - Change nothing. A root whose record is evicted can still compile twice
    per side, which fails the goal of one compilation.
  - A larger store bound. A 1 GiB bound, measured on 2026-12-03 on `main` at
    `56c586ed0` while the capture compilations still ran, removed 90% of the
    compilations, but the core used about 290 MB more. The sidecar pool admits
    sidecars by free memory, under
    [Default Admission](../../docs/protocol/mokly-sidecar-memory.md#default-admission).
    So it started 12 sidecars instead of 16, and it ran at most 2 renders at
    once in `review.compare-views` instead of 4. That phase took 166.0 s
    instead of 110.2 s. It fails the memory goal.
  - Class maps of the CSS Module files only. They change which reads
    validation makes and when a broken stylesheet fails.
  - A disk tier for evicted records. A tier for a later process breaks the
    decision in force that stylesheet processing results stay inside their
    process, at `docs/protocol/mokly-sidecar-postcss.md:126-133`. A tier inside
    one process writes and reads every evicted record of about 762 KB and needs
    its own byte bound and cleanup, for the reuse that F gives in memory.
- **Wider fix:** F. Compact records let every reader of a store find its
  records, graph preparation and the base class-map pass alike, where a
  hand-off serves only the repeat inside one attempt. F holds only while every
  compact record fits in 64 MiB.
- **Previous examples:**
  - The 3,868 capture compilations of the same build came from the same store
    wipe. The kept stylesheet text removed them.
  - Commit `ee7d8ea73` (#242) shared the PostCSS context evidence after copies
    in each record filled the same store, as
    `docs/protocol/mokly-imported-styles-postcss.md:141-145` records.
  - The compact tier of evicted documents in the render cache,
    `docs/protocol/mokly-runtime.md:52-61`.
- **Related:**
  - `plans/follow-ups/class-map-path-chosen-by-caller.md`: the same code. Both
    cite `ClassMapWorker` and the batch `commit` call of `parallel_maps` at
    `stylesheet_class_maps.rs:121`. Its option D deletes that batch, and its
    options C and E restructure the class-map pass, whose bundles C, D, and E
    here hand off. Neither item waits for the other.
  - `plans/follow-ups/closure-read-items-stale-facts.md`: it records stale
    facts of this item. The readers bullet and option D leave out the closure
    read, the memory-owner bullet does not name `ClosureCompilations`, and the
    **Location** lacks `docs/architecture/memory-bounds.md:13-18`. Its option
    B corrects them. Neither item waits for the other.
  - `plans/follow-ups/css-bundling-global-pool.md`: the same compilations.
    Step 5 of its task finds which threads run the bundles of `class_maps` and
    of stylesheet resource evaluation. A to F here each remove some
    compilations of graph preparation, and A and F also some base compilations
    of the class-map pass. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-cache-across-restarts.md`: the same store and
    record files. A stored record format must follow the compact records of F
    here. Neither item waits for the other.
  - `plans/follow-ups/postcss-config-inputs-per-record.md`: the same class of
    cause. Copies in each record fill the 64 MiB bound, and the store then
    removes every record. Its option E shares the configuration inputs of a
    PostCSS context, as F here shares the parts of one file. Neither item waits
    for the other.
  - `plans/follow-ups/certified-core-stylesheet-records.md`: the same record
    files. Its certificate adds proofs to each core-only record, which changes
    the record charge that F here makes smaller. Neither item waits for the
    other.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: the same
    root jobs. Its option E compresses each stylesheet in those jobs, after the
    `bundle` call that C, D, and E here serve from a hand-off. Neither item
    waits for the other.
  - `plans/follow-ups/head-graph-preparation-cost.md`: the same span,
    `graph.prepare`. Its measured Serve edits bundled no stylesheet, so this
    cost shows in builds, whose stylesheet stores start empty, not in those
    edits. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-key-unread-settings.md`: the same record key.
    A pull request that changes an unread setting makes every base lookup miss
    the head records, which takes away the base reuse of A and F here. Neither
    item waits for the other.
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same store
    file. Its option B can reach `crates/mokly-render/src/stylesheet_store.rs`,
    which A and F here change. Neither item waits for the other.
  - `plans/follow-ups/postcss-request-order-varies.md`: the same request order.
    B here changes the order in which graph preparation asks for roots, and the
    cumulative module evidence of a PostCSS result depends on that order. C, D,
    and E here hand graph preparation bundles that the class-map pass compiled
    in its own order. Neither item waits for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: a weak link, the
    same root jobs. Each root job checks cancellation before its `bundle` call,
    which C, D, and E here serve from a hand-off. Neither item waits for the
    other.
  - `plans/follow-ups/closure-root-compiles-twice-in-batch.md`: the same
    class, a stylesheet root that compiles twice in one pipeline, and the same
    code. Its option A lets the class-map batch commit the kept compilation of
    a renderer or preview root instead of compiling that root again on a
    worker, and `CachedStylesheets::commit` drops that kept compilation. D and
    E here keep each bundle of the class-map pass in `commit`, so a change of
    `commit` for either item must keep the rule of the other. The two items
    share no fix. Neither item waits for the other.
  - `plans/follow-ups/coalesce-document-composition.md`: the same code. Its
    options C and D let concurrent misses of one stylesheet root share the
    work of `CachedStylesheets::bundle`. A and F here change which records
    the lookup finds. C, D, and E here serve that call from a hand-off. A
    change of `bundle` for either item must keep the rule of the other.
    Neither item waits for the other.
  - `plans/follow-ups/heap-growth-gains-missed-template.md`: the same
    measurement rule. That item applies Cal's memory bars of 2026-12-03 to
    the heap growth factor of the sidecars, and the factor 1.75 fails both
    bars. Neither item waits for the other.
- **Recommendation:** F. It removes the most compilations, the second
  compilation of every root and the base compilations of unchanged roots,
  inside the existing store bounds and with no new memory owner.
- **Action:** ask the user, because each option trades memory against
  compilations under the memory of `main`, and no option is clearly best
  before the compact forms are designed and measured.
