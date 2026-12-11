# Preparations without a capture compress every stylesheet

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 1:
  a new problem inside the scope, which the checks of findings 1 and 3
  found.
- **Location:** `crates/mokly-graph/src/graph.rs:123-200` (the bundle
  registration loop, which calls `StylesheetTexts::keep` at line 136),
  `crates/mokly-graph/src/stylesheet_text.rs` (`StylesheetTexts::keep`),
  `crates/mokly-graph/src/evaluation.rs:32` (the read of the kept text),
  `crates/mokly-graph/src/stylesheet_jobs.rs:15` (the root job),
  `crates/mokly-graph/src/workers.rs:163` and `:231`
  (`RenderWorkers::stylesheets`), `crates/mokly-cli/src/serve.rs:59-68` (the
  graph factory call and the Serve head preparation),
  `crates/mokly-cli/src/serve_preparation.rs:39` and `:55`,
  `crates/mokly-cli/src/serve_rebuild_action.rs:65` and `:97`,
  `crates/mokly-cli/src/build_prepare.rs:90-123` (`CatalogueBuild::capture_head`,
  the only caller of `ChangesService::capture_head`),
  `crates/mokly-cli/src/build_changes.rs:42-75` (a build with Changes, which
  captures no side),
  `crates/mokly-cli/src/serial_stylesheets.rs`,
  `crates/mokly-compare/src/capture_styles.rs:98` (the reader of the kept
  digest) and its tests, and `docs/protocol/mokly-imported-styles-assets.md:174-192`
  (the rules of the kept text).
- **Reason:** The cost is an estimate that nobody measured, in Serve or in a
  build with Changes, and a measurement must choose the option first.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Kept text:** the zlib-compressed CSS and SHA-256 digest of each
    generated stylesheet, which `StylesheetTexts` in
    `crates/mokly-graph/src/stylesheet_text.rs` keeps per render generation,
    up to 64 MiB.
  - **Serve head:** the render generation of the working tree in
    `mokly serve`, which Serve prepares at startup and again after each edit.
  - **Root job:** the bundle of one stylesheet root on a render worker,
    `StylesheetWorker::stylesheet`, which `Graph` implements at
    `crates/mokly-graph/src/stylesheet_jobs.rs:15`.
  - **Comparison capture:** the bounded store of the inputs of one side: the
    head of a `build` or `publish` without Changes, and the base side of
    Serve. Since 2026-12-03, a build with Changes captures no side.
  - **Conductive #709:** pull request #709 of `Firna-AI/conductive`, a large
    Mokly catalogue for build measurements, with head `fa86dd8b1` and base
    `9d94cdcc`.
- **Background:**
  - The branch above added the kept text on 2026-12-03. Graph preparation
    fills it in the bundle registration loop of
    `crates/mokly-graph/src/graph.rs`, one root after another, on the
    preparing thread. For each root, `StylesheetTexts::keep` compresses the
    CSS with `Compression::fast()`. Then it computes the SHA-256 digest of
    each text that fits.
  - Only the serial loop knows how much of the 64 MiB bound is left for each
    root, because admission follows root order. A review fix of 2026-12-03
    caps each compression at that space, so a text that cannot fit stops
    early.
  - `Session::resource` serves a render cache miss of a kept stylesheet from
    the kept text, before it calls the stylesheet bundler, at
    `crates/mokly-graph/src/evaluation.rs:32`. Only a stylesheet past the
    bound compiles again. This holds in Serve too.
  - The comparison capture takes the same buffer and digest through
    `RenderGeneration::kept_stylesheet`, so it skips the compression and the
    hash that it made before. A `build` or `publish` without Changes captures
    its head, so there the work only moves.
  - Since 2026-12-03, a `build` or `publish` with Changes captures no side.
    It runs the view pass of `docs/protocol/mokly-build-pass.md`, which
    reads, compares, and writes each view in turn after both preparations.
    Its stylesheet reads use the kept text, but nothing reads the kept
    digests of its two preparations.
  - Serve captures only its base side, through `Changes::classify`, at
    `crates/mokly-cli/src/serve_changes_classification.rs:139` and
    `crates/mokly-compare/src/base_classification.rs:161`.
    `FrozenResources::kept_stylesheet` passes the kept text to that capture,
    at `crates/mokly-server/src/comparison_graph.rs:100-102`. So the base work
    is not new.
  - Serve never captures its head. `CatalogueBuild::capture_head`, at
    `crates/mokly-cli/src/build_prepare.rs:90-123`, is the only caller of
    `ChangesService::capture_head`. A build without Changes calls it at
    `build_prepare.rs:133`. A build whose base preparation makes Changes
    unavailable calls it at `crates/mokly-cli/src/build_changes.rs:80`.
    Only `build` and `publish` construct `CatalogueBuild`, at
    `crates/mokly-cli/src/static_runtime.rs:157`. Serve passes its head to
    `compare_prepared` with no capture, at
    `crates/mokly-compare/src/base_classification.rs:220`. So in each Serve
    head preparation, this work is new work before Serve publishes.
  - Serve prepares its head at startup, through
    `crates/mokly-cli/src/serve_preparation.rs:39`, and after each edit,
    through `crates/mokly-cli/src/serve_rebuild_action.rs:65`. Both call
    `CatalogueServe::prepare`, which calls `graph.prepare` at
    `crates/mokly-cli/src/serve.rs:68`.
  - Serve prepares the head a second time in the same attempt when the new
    watched roots reach a folder that the active file watcher does not watch.
    This happens at `serve_preparation.rs:52-55` and
    `serve_rebuild_action.rs:88-97`. After an edit, it also happens when a
    file that left the source list matches a `rebuild` watch rule. Serve sets
    that flag, `recheck_vite_setup`, at
    `crates/mokly-cli/src/serve_services.rs:260-263`. Such an attempt does
    this work twice.
  - The root jobs of the Serve head run in parallel on the render pool.
    Serve's base roots bundle on the calling thread, through
    `SerialStylesheets` in `crates/mokly-cli/src/serial_stylesheets.rs`.
  - In the Serve head and in a build with Changes, nothing reads the kept
    digest today. The only product reader of `KeptStylesheet::digest` is the
    comparison capture, at `crates/mokly-compare/src/capture_styles.rs:98`.
  - The design call of 2026-12-03 estimates about 0.3 s per side on
    Conductive #709, which has 632 head stylesheet roots. The review check of
    the same day estimates about 0.5 ms of compression and hashing for each
    root. Nobody measured how that time splits between the compression and
    the hash. Nobody measured Serve. The kept text of #709 holds about 12 MB
    per generation.
  - The branch above measured only `build`, whose captures then skipped the
    same work. Nobody measured this work alone in a build with Changes since
    it lost its captures. Nobody knows the share of that time in the edit
    time of Serve on a large catalogue.
  - Requirements that stay, from the section "Kept Stylesheet Text" of
    `docs/protocol/mokly-imported-styles-assets.md:174-192`:
    - Each generation keeps the text of its stylesheets "compressed and with
      their digests" until it ends, up to 64 MiB of compressed text.
    - In root order, a text that does not fit the rest of the bound stays
      out, and a later text that fits stays in.
    - The kept text changes no output byte, warning, or failure.
- **Problem:** Each Serve head preparation and both preparations of a build
  with Changes compress every stylesheet root and hash each kept text on the
  preparing thread. No comparison capture takes that work off a later step,
  and nothing reads the digests. The design call of
  2026-12-03 estimates about 0.3 s per preparation on Conductive #709.
- **Impact if no action:** Serve can start, and publish each edit of a large
  catalogue, about 0.3 s later than before 2026-12-03. A build with Changes
  of such a catalogue spends about 0.3 s on this work in each preparation,
  before its view pass starts.
- **Root question:** How does each preparation keep its stylesheet text
  without a longer wait before Serve publishes or the view pass starts?
- **Options:**
  - **A.** Change nothing. Serve keeps the estimated 0.3 s of serial work in
    each head preparation on Conductive #709. A build with Changes keeps it in
    both preparations. In return, a render cache miss of a kept stylesheet
    decompresses its text in place of a compilation. Effort: Small.
  - **B.** Compute the digest of a kept text only when a comparison capture
    or a digest read first asks for it. Each Serve head preparation then
    saves the hash share of the work, which nobody measured, and the
    compression stays serial. A first request decompresses the text before
    it hashes. In a `build` or `publish` without Changes, the head capture
    asks for every head digest. So the hash moves into the parallel capture
    tasks, with one more decompression per stylesheet. A build with Changes
    asks for no digest, so B removes the hash from both of its preparations.
    Admission still charges the digest.
    `KeptStylesheet::digest` becomes a value that its first read fills. That
    changes its reader at `crates/mokly-compare/src/capture_styles.rs:98`,
    the sharing test in
    `crates/mokly-compare/src/_tests_/capture_styles_tests.rs`, and the graph
    tests at `crates/mokly-graph/tests/stylesheet_text_tests.rs:114` and
    `crates/mokly-graph/src/_tests_/stylesheet_text_tests.rs:36`. The
    sentence "compressed and with their digests" of that section may then need to
    say when the digest exists. Effort: Small.
  - **C.** Keep no stylesheet text in the Serve head. Graph preparation takes
    a setting, and only the Serve head preparation turns the kept text off.
    `build`, `publish`, and the Serve base keep it. A render cache miss of a
    Serve head stylesheet then compiles again, as before 2026-12-03. C
    changes the requirement of that section that each render generation keeps its
    stylesheet text, so the user decides. Effort: Medium.
  - **D.** Measure first, then act:
    - Get the catalogue. Clone `https://github.com/Firna-AI/conductive.git`
      and check out `fa86dd8b1a92c378b21198b83f4e4f8f83564815`, an earlier
      head of pull request #709. If no branch holds it, run
      `git fetch origin fa86dd8b1a92c378b21198b83f4e4f8f83564815`. Its base,
      `9d94cdccaedfabc8b3705de54159f91a240cbb32`, is in its history. Run
      `npm ci` in the checkout.
    - Build two arms: the `main` commit before the kept text merged,
      `e7631becf`, and the merge commit of the kept text, `807aaedcc`. In
      each Mokly checkout, run `npm run build` and
      `cargo build --locked --release --package mokly-cli --bin mokly --target x86_64-unknown-linux-gnu`.
    - Install one arm at a time into the catalogue. Copy its release binary
      over `node_modules/@mokly/native-linux-x64-gnu/bin/mokly`, and its
      `packages/mokly/dist` over `node_modules/@mokly/mokly/dist`. Set the
      `version` of both `package.json` files to the version that the binary
      prints with `--version`.
    - Run
      `./node_modules/.bin/mokly serve --config mokly.config.json --base 9d94cdcc --port 0 --debug-timings 2> timings.log`.
      When the first `end` record of `changes.classify` appears, add one
      word to the `description` of
      `docs/mockups/src/entries/marketing/index.mockup.tsx` in the Conductive
      checkout. That edit changes no stylesheet. When the next `end` record of
      `changes.classify` appears, stop Serve.
    - `--debug-timings` writes JSON lines with the prefix `[mokly:timing] `
      to stderr. Take the `durationMs` of each record whose `event` is `end`
      and whose `stage` is `graph.prepare`. Serve prints that stage, at
      `crates/mokly-cli/src/serve_trace_stages.rs:14`. The base preparation
      writes such records too. On the large HTML fixture on 2026-11-18, the
      order was the first head, the first base, and then the edited head. The
      large HTML fixture is the catalogue that
      `npm run fixture:large -- --variant html` generates, as
      `tests/fixtures/large/README.md` says.
    - In each arm, also run
      `./node_modules/.bin/mokly build --config mokly.config.json --base 9d94cdcc --debug-timings 2> build-timings.log`.
      A build prepares the head first, so its first `graph.prepare` end record
      is the head span of the build.
    - Run at least three interleaved pairs. Compare the first head span, the
      edited head span, and the head span of the build between the two arms.
      When the kept text makes any of them longer than the spread of one
      arm's samples, apply E. Otherwise apply A, and delete this item.
    - Cost: one measurement and no product change. Effort: Medium.
  - **E.** Compress and hash in the root jobs, and admit in root order in the
    serial loop. The root jobs of the Serve head already run in parallel on
    the render pool. The root jobs of both preparations of a build do too.
    Preparation can pass its own `StylesheetWorker`, which
    keeps the compressed text of each bundle by route. Then
    `RenderWorkers::stylesheets` keeps its signature: in its default, in
    `ThreadWorkers`, and in its four forwarders in `crates/mokly-cli`. Two
    other items change that scheduler, so read their state first: option C
    of `plans/follow-ups/indexed-results-helper.md` and option B of
    `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`. Cost:
    every compressed text exists beside every bundle before the loop starts.
    So the peak of preparation can grow by up to the kept text, about 12 MB
    on Conductive #709. A root job cannot know how much of the bound is
    left, so it cannot cap its compression as the loop does. Past the bound,
    the jobs compress texts in full that the loop then drops. The Serve base
    gains nothing, because its roots bundle on the calling thread. Effort:
    Medium.
  - **F.** One ordered job compresses and admits the texts in root order,
    while the preparing thread plans the documents. The planning and policy
    steps at `crates/mokly-graph/src/graph.rs:201-266` do not read the kept
    text, and the job ends before `Session::new` takes it. Admission keeps
    root order and the exact space that is left. Cost: `RenderWorkers` has
    no call that runs a job beside its caller. So F needs a new worker call,
    or one scoped thread outside the render pool. A new call with a serial
    default body is the case that
    `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`
    describes. F hides the work only when the planning takes longer than the
    compression. Effort: Medium.
  - **G.** Reuse the kept text of the previous Serve head for each root whose
    stylesheet key did not change. The previous head is still installed
    while Serve prepares the next one. The render cache already keys the CSS
    of each root by this key across generations, at
    `crates/mokly-graph/src/graph.rs:137-144`. So G adds no new trust in the
    key. An edit that changes no stylesheet then compresses nothing, but
    startup still compresses every root. Cost: a hand-off of the previous
    kept text into `Graph::prepare`, through `ServePreparation::prepare` and
    the graph factory call at `crates/mokly-cli/src/serve.rs:59`. Effort:
    Large.
- **Left out:**
  - A faster codec, or a lower zlib level. `Compression::fast()` is the
    fastest zlib level that still compresses. Another codec changes the
    buffer that the comparison capture decodes and charges in full, and the
    hash stays. E is better on the wait, on memory, and on risk, and a codec
    gains only total CPU.
  - A faster hash than SHA-256. The readers of a stylesheet digest compare
    it with digests from other paths, which compute SHA-256 with
    `mokly_model::material::digest`. A different hash would not match them.
  - Compression after Serve publishes. In that gap, a read of a stylesheet
    whose bytes the render cache dropped compiles again. The section "Kept
    Stylesheet Text" allows that only for a text past the bound.
- **Wider fix:** E. Each per-root step then runs in the root jobs, so a later
  per-root step does not make the serial loop longer either.
- **Previous examples:** `plans/follow-ups/head-graph-preparation-cost.md`
  records the same class. There, the planning loops of `planning::documents`
  run on the calling thread. The head `graph.prepare` of an edit of the large
  HTML fixture took a median of 1,446 ms. Its option E moves those loops onto
  the render workers.
- **Related:**
  - `plans/follow-ups/head-graph-preparation-cost.md`: the same span,
    `graph.prepare`, and the same wait before Serve publishes an edit. Both
    items time that span in Serve edits, so one setup can serve both
    measurements. Neither item waits for the other.
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same
    kept digest. B here computes a digest only at its first request. Option
    G there records the digest of every root during preparation, so the two
    options conflict. Choose them together. Options F and G there give the
    Serve head a use for the digest that each preparation computes.
  - `plans/follow-ups/validation-identity-holds-input-lock.md`: B here moves
    the first hash of each kept stylesheet into a digest read. Serve's
    validation workers make such reads while they hold the input lock of
    that item. Neither item waits for the other.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md`: the same
    file and test. B here changes `KeptStylesheet::digest`, its reader at
    `crates/mokly-compare/src/capture_styles.rs:98`, and the sharing test.
    Option A there adds a case to the same test file. Neither item waits for
    the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: its
    option B removes the serial `stylesheets` default at
    `crates/mokly-graph/src/workers.rs:163`, which E here keeps. F here adds
    a new `RenderWorkers` call, the case that item describes. Neither item
    waits for the other.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets`, at `crates/mokly-graph/src/workers.rs:231`,
    onto a new helper. E here relies on that scheduler to run the root jobs
    in parallel. Neither item waits for the other.
  - `plans/follow-ups/css-bundling-global-pool.md`: the same code:
    `SerialStylesheets`, the stylesheet root jobs, and the compile in
    `Session::resource`. Neither item waits for the other.
  - `plans/follow-ups/watch-candidate-second-preparation-type.md`: the same
    lines, `crates/mokly-cli/src/serve_preparation.rs:52-61` and
    `crates/mokly-cli/src/serve_rebuild_action.rs:88-104`, where Serve
    prepares a rechecked candidate a second time. Neither item waits for the
    other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: the same loop
    and the same compression. Its option D is option E here. Its option A
    checks cancellation at the top of each pass of the loop. F here moves the
    compression into one ordered job, which then needs its own check before
    each root. Neither item waits for the other.
  - `plans/follow-ups/stylesheet-rebuild-cache-insert-untested.md`: C here
    keeps no stylesheet text in the Serve head. Every render cache miss of a
    Serve head stylesheet then reaches the bundler and the render cache
    insert that the test of that item checks. Neither item waits for the
    other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: the same kept
    text. Its options B and C charge each kept buffer by its allocator block,
    and its option C changes `KeptStylesheet::encoded` beside the digest that
    B here changes. Under E here, the root jobs must make the same exact
    buffers and charges. Neither item waits for the other.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: the same
    root jobs of graph preparation. Its options C, D, and E serve the bundle
    call of each root job from a hand-off of the class-map bundle, and E here
    compresses each stylesheet after that call. Neither item waits for the
    other.
  - `plans/follow-ups/coalesce-document-composition.md`: the same miss path.
    After a render cache miss, `Session::resource` reads the kept text, at
    `crates/mokly-graph/src/evaluation.rs:32`. It bundles a root again only
    when the kept text lacks that root. C here removes the kept text of the
    Serve head, so more
    misses reach the bundler that the options of that item coalesce. Neither
    item waits for the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. Its work deletes `CatalogueBuild::capture_head` and `ChangesService::capture_head`, which this item names.
  - `plans/follow-ups/build-error-static-converted-by-hand.md`: a weak link, the same file. Its option D changes the calls at `crates/mokly-cli/src/build_changes.rs:63` and `:128`, inside the range that this item cites. The change that lands second re-anchors the other's lines. Neither item waits for the other.
- **Recommendation:** D. No option is clearly best until a measurement in
  Serve and in a build shows the cost, and D shows it with no product change.
  E best protects the codebase, because it keeps per-root work off the
  preparing thread.
- **Action:** fix after merge, apply D, because nobody measured the cost, and
  the rule in D then chooses E or A without the user.
