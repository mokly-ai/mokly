# Two preparation passes skip the cancellation check

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 2:
  finding 5, "Cancelled preparation keeps compressing stylesheets", and the
  problem outside the scope that its check found in the watch-rules pass.
  Option F is the blocked wider fix of the class, finding 10 of the same
  round.
- **Location:** `crates/mokly-graph/src/graph.rs:123-201` (the bundle
  registration loop, which calls `StylesheetTexts::keep` at line 136),
  `crates/mokly-graph/src/watch_rules.rs:112-160` (the walk of the watch
  rules in `matches`, with the digest at line 30), `crates/mokly-graph/src/graph.rs:215-216`
  (the call of that walk), `crates/mokly-graph/src/stylesheet_jobs.rs:15-17`
  (the check of each root job), `crates/mokly-graph/src/workers.rs:268-280`
  (`check_cancelled`), `crates/mokly-cli/src/cancelled_work.rs:108-119` (the
  checks of the source tree), `crates/mokly-graph/src/_tests_/cancellation_tests.rs:132`,
  `crates/mokly-graph/src/_tests_/watch_rules_tests.rs`,
  `crates/mokly-graph/delivery.md:32-34`,
  `docs/protocol/mokly-base-preparation.md:193-195`
  ([Cancellation](../../docs/protocol/mokly-base-preparation.md#cancellation):
  "While Serve prepares a base, the cancellation ..."), and
  `docs/protocol/mokly-terminal-errors.md:70-71`.
- **Reason:** The extra work happens only in a cancelled preparation and
  gives no wrong output, and the fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Graph preparation:** `Graph::prepare` in
    `crates/mokly-graph/src/graph.rs`, which builds one render generation,
    with its stylesheet bundles and document plans, before any document
    renders.
  - **Stylesheet root:** a CSS entry point that Mokly bundles into one
    generated stylesheet, a `StylesheetRoot` in `crates/mokly-css/src/types.rs`.
  - **Kept text:** the zlib-compressed CSS and SHA-256 digest of each
    generated stylesheet, which `StylesheetTexts` in
    `crates/mokly-graph/src/stylesheet_text.rs` keeps per render generation,
    up to 64 MiB.
  - **Conductive #709:** pull request #709 of `Firna-AI/conductive`, a large
    Mokly catalogue for build measurements, whose head has 632 stylesheet
    roots.
  - **Official check:** a paired measurement of the time and memory of a
    Conductive #709 build, before and after a change that alters the build
    path.
- **Background:**
  - Graph preparation checks cancellation through `check_cancelled`, at
    `crates/mokly-graph/src/workers.rs:268-280`. That function reads
    `RenderWorkers::cancelled`. Its comment says: "Stop preparation before
    the next entry or stylesheet starts."
  - `CancellableWorkers` in `crates/mokly-cli/src/cancelled_work.rs` answers
    that read, at lines 183-185. `build` and `publish` give it the
    cancellation of the command, at `crates/mokly-cli/src/render_runtime.rs:210`.
    Serve gives it the lifetime of a base preparation, at
    `crates/mokly-cli/src/serve_eager_native.rs:166` and
    `crates/mokly-cli/src/serve_changes_native.rs:159`.
  - Preparation checks before each catalogue entry, at
    `crates/mokly-graph/src/graph.rs:73-74`. Each root job checks before it
    bundles its root, at `crates/mokly-graph/src/stylesheet_jobs.rs:15-17`.
    After a failed root, `ThreadWorkers::stylesheets` starts no later root.
  - After the root jobs return, the bundle registration loop at
    `graph.rs:122-200` takes each bundle in root order, on the preparing
    thread. For each root, it hashes each input file and the CSS into the
    stylesheet keys, at `crates/mokly-graph/src/stylesheet_keys.rs:16` and
    `:69-71`.
  - The loop then calls `StylesheetTexts::keep`, at line 135. That call
    compresses the CSS with `Compression::fast()`, up to the space left in
    the 64 MiB bound, and hashes each text that fits. Then the loop inserts
    the CSS into the render cache, at lines 136-144. The loop has no
    cancellation check.
  - The branch above added the kept text on 2026-12-03. On `origin/main` at
    `1a86f5182`, the same loop had no check either, and it already hashed the
    inputs and the CSS of each root after cancellation. The compression makes
    that work larger.
  - `watch_rules::inputs` runs next in every preparation, at
    `graph.rs:214-215`. It returns at once when the configuration has no
    watch rules, at `crates/mokly-graph/src/watch_rules.rs:88-95` and
    `:33-35`. Otherwise the walk of `matches`, at `watch_rules.rs:112-160`,
    reads each folder of the source tree from the repository root. It skips
    some folders, such as `node_modules`. `inputs` digests each file that a
    rebuild or reload rule matches, at line 30. The walk has no cancellation
    check either, also on `origin/main`.
  - `watch_rules::rebuild_files`, at `watch_rules.rs:43-60`, runs the same
    walk. Serve calls it after a head preparation, at
    `crates/mokly-cli/src/serve_services.rs:261`. The Vite setup of the
    sidecar bundles calls it, at `crates/mokly-render/src/bundle_inputs.rs:29-30`.
    It turns every error into an empty list, at `watch_rules.rs:54-57`.
  - Each preparation reads through `CancellableTree`, with the cancellation of
    its workers. Its `digest` and `children` check that cancellation, at
    `crates/mokly-cli/src/cancelled_work.rs:108-119`. So after cancellation,
    the walk ends at its next folder read that the source snapshot has not
    cached. That read fails, and the walk returns the error "watch inputs
    could not be read", at `watch_rules.rs:114-117`.
  - The source snapshot, `SourceSnapshot` in
    `crates/mokly-graph/src/source_snapshot.rs`, keeps each folder list and
    digest that the preparation already read. It answers them with no check.
    A digest that fails after cancellation gives an empty hash, at
    `watch_rules.rs:30`.
  - `build` and `publish` still report that error as a cancelled build.
    `pre_installation::settle` turns it into `BuildError::Interrupted`, at
    `crates/mokly-cli/src/pre_installation.rs:19-26`.
    `crates/mokly-cli/src/build_output.rs:139-143` prints that error as
    `build cancelled`.
  - The next check comes in `planning::documents`, which `graph.rs:224`
    calls. So a cancelled preparation returns its error only after the loop
    ends and the walk stops.
  - `docs/protocol/mokly-base-preparation.md:193-195`
    ([Cancellation](../../docs/protocol/mokly-base-preparation.md#cancellation):
    "While Serve prepares a base, the cancellation ...") says: "While Serve
    prepares a base, the cancellation of its owner stops all of its base
    work." `docs/protocol/mokly-terminal-errors.md:70-71` says: "The first
    interrupt cancels source reads, graph preparation, and queued renders,
    then drains the sidecar pool." Neither rule gives a time limit. A step
    that already runs can finish.
  - Serve waits for a cancelled eager base preparation before its next pass.
    `crates/mokly-server/src/background.rs:69` calls `drain`, which joins the
    preparation at line 179.
  - By the estimates of 2026-12-03, the compression and the hashes of the
    kept text take about 0.3 s of one thread on Conductive #709, and the kept
    text holds about 12 MB. A cancelled preparation drops that text when it
    returns its error. Nobody measured the walk.
- **Problem:** When cancellation comes after the last root job has passed its
  check, the registration loop at `crates/mokly-graph/src/graph.rs:123-201`
  still compresses, hashes, and caches each root, 632 passes on
  Conductive #709. Neither that loop nor the walk calls `check_cancelled`.
  The walk stops only at its next folder read that the source snapshot has
  not cached.
- **Impact if no action:** A cancelled preparation can spend up to about
  0.3 s of one thread and up to about 12 MB of short-lived memory on
  Conductive #709, plus a short part of the walk. A cancelled build exits, and
  Serve starts its next pass, that much later, but the output stays correct.
- **Root question:** How does a cancelled graph preparation start no more
  per-root or per-file work after its roots are bundled?
- **Options:**
  - **A.** Check cancellation at the top of each pass of the loop, and in the
    walk.
    - In the registration loop, call `check_cancelled(self.workers.as_ref())?`
      first in each pass. A root that already started its pass finishes it.
    - Pass the workers into `watch_rules::inputs`. Give `matches` a
      cancellation check as a closure. Call it before each folder read, at
      `watch_rules.rs:114`, and before each `record` call, at line 158. The
      digest of `inputs` runs inside `record`.
    - `inputs` passes `check_cancelled` with its workers. `rebuild_files`
      passes a check that never fails. So its two callers and its test, at
      `crates/mokly-graph/src/_tests_/watch_rules_tests.rs:57`, stay
      unchanged. The reads of `rebuild_files` still stop after cancellation
      through `CancellableTree`.
    - The walk then stops at its next check, also in a folder that the source
      snapshot holds, and it returns the cancellation error.
    - An uncancelled build of Conductive #709 adds 632 flag reads in the
      loop.
    - Add a regression test for the loop to
      `crates/mokly-graph/src/_tests_/cancellation_tests.rs`, beside
      `preparation_stops_before_the_next_stylesheet_root` at line 132. Give it
      the roots `a.css` and `b.css` and an empty catalogue, as that test does.
      The cancellation mock gives false before each root job, both roots
      bundle, and the next read gives true. Assert the cancellation error with
      `assert_cancelled`.
    - Without the check, that case fails. The loop calls
      `RenderCache::insert` on the mock, which has no clause for it. The mock
      panics, and `Graph::prepare` returns `PreparationPanicked` from
      `Graph::prepare_session`, at
      `crates/mokly-graph/src/session_build.rs:37-42`.
    - Add a regression test for the walk to
      `crates/mokly-graph/src/_tests_/watch_rules_tests.rs`. Give it a watch
      rule that matches a file in the first folder. Its
      `RenderWorkersMock::cancelled` clause, from `crate::workers`, gives
      true after the first folder read. Assert no `SourceTree::digest` call.
    - `assert_cancelled` is private to `cancellation_tests.rs`. So the walk
      test checks the error itself: `GraphError::Runtime` with the code
      `RuntimeCode::Cancelled`. `watch_rules_tests.rs` imports none of
      `RenderWorkersMock`, `GraphError`, and `RuntimeCode` yet.
    - The existing test of that file,
      `nested_watch_input_hashes_have_the_same_posix_keys_on_every_host`,
      calls `watch_rules::inputs` at line 51. That call then passes the
      workers too, for example the same `Unimock` value. With no `cancelled`
      clause, that value runs the default body, which gives false.
    - Update the cancellation sentence of
      `crates/mokly-graph/delivery.md:32-34`, a page that the crate README
      links. It names only the checks of the root jobs and of the entries.
    - Cost: a step that runs when cancellation comes still finishes. Effort:
      Small.
  - **B.** Check cancellation inside `StylesheetTexts::keep`, before it
    compresses and between the chunks that the encoder writes. Return the
    error to the loop. It saves at most one compression more than A. It
    changes the encoder path of every build, so it needs a new official
    check. The walk still needs the check of A. Effort: Small.
  - **C.** Use one ordered iterator that checks cancellation before it yields
    each root or document entry. It moves the checks of both kinds of loop to
    one place. The document loops already check each entry. The iterator
    does not cover the walk, so the walk still needs the check of A. It
    reaches the planning files. Effort: Medium.
  - **D.** Compress and hash inside each root job, after its bundle. A root
    job that has not started then does neither. A root job does not know how
    much of the bound is left, so the compression loses its early stop. It
    adds up to about 12 MB of peak memory on Conductive #709, and it needs a
    new official check. The key hashes and the cache insert of the loop, and
    the walk, still need the check of A. Effort: Medium.
  - **E.** Keep the stylesheet text in a cancellable stage on the render
    workers, with bounded admission in root order. It changes the worker
    scheduler in `crates/mokly-graph/src/workers.rs` and its wrappers. The
    walk still needs the check of A. Effort: Large.
  - **F.** Do A, and add a test for the class. The test cancels graph
    preparation at each cancellation point, and asserts that no later
    per-root, per-file, or per-entry work starts. Blocked: a test for the
    class needs the user's approval. Effort: Large.
- **Left out:**
  - A check after the whole loop. Every remaining compression still runs.
  - One check before the loop and one before the walk. A cancellation during
    the loop still lets each later root run. During the walk, each folder
    that the source snapshot holds still runs with no check. So A is better.
  - A Serve that does not wait for a cancelled preparation. It breaks
    `docs/protocol/mokly-eager-base-preparation.md:102-104`: Serve waits for
    the work of a cancelled preparation before it releases its sources and
    leases.
  - Compression at the first read of each stylesheet. It breaks the rule of
    the section "Kept Stylesheet Text" of
    `docs/protocol/mokly-imported-styles-assets.md`: after the render cache
    drops the bytes of a kept stylesheet, a read takes them from the kept
    text and does not build the stylesheet again.
- **Wider fix:** F. It is blocked, because a test for the class needs the
  user's approval. So the fix applies A.
  - The class has five recorded cases: the loop and the walk here, the reads
    of the comparison output of a cancelled build until 2026-12-03,
    `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`, and
    `plans/follow-ups/build-sigterm-exit-delay.md`. F covers only the two
    cases of graph preparation.
  - C is not the wider fix. It adds the check to the registration loop, but
    it covers only loops over roots and entries, not the walk or a new pass
    of another shape. So it does not prevent the class. It is a larger direct
    fix, and A is the smaller one.
  - The review of 2026-12-03 recommends no class test for now: each recorded
    case is Low and Rare with no wrong output, and a check for each pass is
    Small. Only the user can choose F.
- **Previous examples:**
  - The former item on capture restores after cancellation, deleted on
    2026-12-03: the comparison output of a cancelled build started capture
    restores and base reads with no check before them, until the view pass
    kept the base usage that those reads took.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: queued
    worker jobs skip unusable work only when each task checks.
  - `plans/follow-ups/build-sigterm-exit-delay.md`: a build in its output
    step can take more than 10 seconds to stop after SIGTERM.
- **Related:**
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: the same
    class of cause. Its option C moves the checks of queued jobs into the
    shared schedulers. The loop and the walk here run on the preparing
    thread, not as scheduler jobs, so C there does not cover them. Neither
    item waits for the other.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: the same
    loop and the same compression. Its option E is option D here. Its option
    F compresses the texts in one ordered job beside the document planning.
    That job then needs its own check before each root. Neither item waits
    for the other.
  - `plans/follow-ups/rebuild-rehashes-unchanged-resources.md`: the same
    loop. Its option G hashes every root in the loop, also a root past the
    bound. The check at the top of each pass in A here also stops that hash.
    Neither item waits for the other.
  - `plans/follow-ups/build-sigterm-exit-delay.md`: the same class of cause,
    build work that continues after a stop signal. There, a build took more
    than 10 seconds to stop after SIGTERM. Neither item waits for the other.
  - `plans/follow-ups/terminal-interrupt-names-no-restores.md`: the same
    interrupt rule, which says that the first interrupt cancels graph
    preparation. The two passes here run on after it until A lands. Neither
    item waits for the other.
  - `plans/follow-ups/indexed-results-helper.md`: the same root jobs. Its
    option C moves `ThreadWorkers::stylesheets`, at
    `crates/mokly-graph/src/workers.rs:231-256`, onto a helper with its own
    cancellation skip. Options D and E here change the same root jobs and
    their scheduler. Neither item waits for the other.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: option E
    here adds a stage on the render workers and changes their wrappers. A new
    scheduler call with a default body is the case that item describes, and
    its option B removes such defaults. Neither item waits for the other.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: a weak link,
    the same root jobs of graph preparation. Its options C, D, and E serve the
    `bundle` call of each root job from a hand-off, after the cancellation
    check of the job. Neither item waits for the other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: the same code.
    Its options A, B, and C change the charge of `StylesheetTexts::keep`, at
    `crates/mokly-graph/src/stylesheet_text.rs:71`, and the cap of
    `compress_within`, at `:99-107`. Option B here adds a check to the same two
    functions. Neither item waits for the other.
  - `plans/follow-ups/vite-static-build-input-evidence.md`: a weak link, the
    same digest of each matched file, at `watch_rules.rs:30`. That item says
    that a static build can miss an edit of a `rebuild` rule file between the
    Vite compile and that digest. A here adds a check before the same digest.
    Neither item waits for the other.
  - `plans/follow-ups/shared-preview-css-per-folder.md`: a weak link, the same
    registration loop. Its option C gives each folder graph its own roots, so
    the loop takes more passes. A here checks before each pass. Neither item
    waits for the other.
- **Recommendation:** A. One check at the top of each pass, and one before
  each read of the walk, stop all per-root and per-file work that has not
  started, with a Small change and two regression tests. F best protects the
  codebase, because a test for the class also catches a new pass without a
  check, but it needs the user's approval.
- **Action:** fix after merge, apply A, because the problem is a Rare product
  bug of Low severity, and the fix does not get harder after the merge.
