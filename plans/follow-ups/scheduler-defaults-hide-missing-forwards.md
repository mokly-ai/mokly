# Serial scheduler and kept-text defaults hide missing forwards

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the wider fix of a test
  finding of its review. The performance orchestrator passed it to Cal on
  2026-12-02.
  Updated on 2026-12-03 from the branch
  `calummoore/conductive-stylesheet-compilations-once-3nk2`, review round 2,
  finding 9, "Tests miss stylesheet sharing through Serve": the
  `kept_stylesheet` case.
- **Location:** `crates/mokly-graph/src/types.rs:184-215`,
  `crates/mokly-graph/src/workers.rs:112-169`,
  `crates/mokly-graph/workers.md:38-66`,
  `crates/mokly-graph/src/types.rs:250-253` (the `kept_stylesheet` default),
  `crates/mokly-server/src/comparison_graph.rs:100-102` (its forward),
  `crates/mokly-compare/src/capture_styles.rs:96` (its reader), and
  `crates/mokly-graph/README.md:99-104`.
- **Reason:** The fix adds a build error, which needs the user's approval.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **`mokly-build-v11`:** the E2B sandbox template that runs Mokly Cloud
    builds, with 4 vCPU.
  - **Scheduler methods:** the methods of the `RenderGeneration` and
    `RenderWorkers` traits in `crates/mokly-graph` that place work on the
    render workers or report their capacity. **Background** names them.
  - **Forward:** a wrapper's own body for a scheduler method or for
    `kept_stylesheet` that calls its inner generation or workers.
  - **Kept text:** the compressed CSS and SHA-256 digest of each generated
    stylesheet that a render generation keeps, which
    `RenderGeneration::kept_stylesheet` shares with the comparison capture.
- **Background:**
  - The scheduler methods of `RenderGeneration` are `comparison_parallelism`,
    `capture_parallelism`, `schedule_capture_window`,
    `schedule_comparison_tasks`, and `schedule_comparison_stream`
    (`crates/mokly-graph/src/types.rs:184-215`).
  - The scheduler methods of `RenderWorkers` are `capture_window`,
    `capture_parallelism`, `prefetch_tasks` for the prefetch tasks,
    `background` for the background lookup, `comparison_tasks`,
    `comparison_stream`, `comparison_parallelism`, `closure`, `document`, and
    `stylesheets` (`crates/mokly-graph/src/workers.rs:111-169`).
  - A build reaches the render workers through wrappers. A build without
    Changes reads through its head capture, `CapturedGeneration` in
    `crates/mokly-compare`, and a build with Changes reads through no
    capture. Then come `Session` in `crates/mokly-graph`, and
    `CancellableWorkers`, `CountedWorkers`, and `CaptureWorkers` in
    `crates/mokly-cli`, down to `ThreadWorkers`.
  - `build` and `publish` always add `CountedWorkers`
    (`crates/mokly-cli/src/capture_workers.rs:98-155`), because they report
    progress (`crates/mokly-cli/src/render_runtime.rs:155-169`).
  - Most scheduler methods have a default body that runs the work on the
    calling thread. Two defaults call other methods instead: `prefetch_tasks`
    calls `capture_window` with the limit of `capture_parallelism`
    (`workers.rs:125-128`), and both `capture_parallelism` defaults return
    `comparison_parallelism` (`types.rs:189-191`, `workers.rs:121-123`).
  - `ThreadWorkers` relies on both. `CaptureWorkers` relies on the
    `prefetch_tasks` default, which runs the early renders of Serve on its
    capture pool through its own `capture_window`. Since 2026-12-03, `build`
    and `publish` start no early renders, and the `early_render_workers`
    method is gone.
  - The "Wrapper forwards" section of `crates/mokly-graph/workers.md` lists
    the forwards that each wrapper must write. A wrapper that does not write
    one silently gets the default.
  - `RenderGeneration::kept_stylesheet`, at
    `crates/mokly-graph/src/types.rs:250-253`, has a default body that gives
    no kept text. `Session` gives the kept text of its generation, at
    `crates/mokly-graph/src/session.rs:262-264`.
  - The comparison capture, the bounded store of the inputs of one side of
    Changes, asks its source for that text before each stylesheet read, at
    `crates/mokly-compare/src/capture_styles.rs:96`. When the call gives
    none, the capture reads, compresses, and hashes the CSS again, and
    nothing fails.
  - Only Serve and a build without Changes make a capture. Only Serve's base
    capture reads through a wrapper today. Serve passes its base to the
    capture through `FrozenResources`, which forwards the method, at
    `crates/mokly-server/src/comparison_graph.rs:100-102`. Since 2026-12-03,
    `base_preparation_forwards_the_kept_stylesheet_buffer_and_digest` in
    `crates/mokly-cli/src/_tests_/serve_changes_base_tests.rs` tests that
    forward.
  - On 2026-12-03, the branch
    `calummoore/conductive-stylesheet-compilations-once-3nk2` estimated that
    the compression and the hash take about 0.5 ms for each stylesheet root.
    Conductive pull request #709 has 632 head stylesheet roots. So a lost
    `kept_stylesheet` forward costs each capture of #709 about 0.3 s of CPU,
    and a second compressed copy of about 12 MB.
  - `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` in
    `crates/mokly-compare/src` keep the default. So do the test doubles
    `CompleteGeneration`, in
    `crates/mokly-compare/tests/byte_equal_support/complete_generation.rs`,
    and `Generation`. No capture reads through those three wrappers today.
  - A new capture of a `CapturedGeneration` reads its source instead, at
    `crates/mokly-compare/src/comparison_capture.rs:94-107`. Serve's
    classification wraps the captured base in `BaseReader`, and each view in
    `RecordingGeneration`, after the capture, at
    `crates/mokly-compare/src/base_classification.rs:214-218` and
    `crates/mokly-compare/src/comparison_preparation.rs:95-105`.
- **Problem:** A wrapper that drops a forward, or a new wrapper that never had
  one, runs that work of a build serially, and nothing fails. Without the
  `kept_stylesheet` forward, the capture behind the wrapper compresses and
  hashes each kept stylesheet again, and nothing fails either. The class has
  four recorded cases, which **Previous examples** gives.
- **Impact if no action:** A later change can silently lose a parallel phase
  of a build, or the kept text of a capture. On `mokly-build-v11`, the
  projection of each entry's workspace on the render workers, added on
  2026-12-02, made the Conductive pull request #709 build 218 s shorter on
  the mean of three pairs.
- **Root question:** How does the code make sure that each scheduler call
  reaches the worker pool and each kept-text read reaches the generation?
- **Options:**
  - **A.** Keep the defaults, and test each forward. Option A of
    `plans/follow-ups/stream-forwarders-untested.md` tests the task and stream
    forwards. The `kept_stylesheet` forward of `FrozenResources` has had its
    test since 2026-12-03. The other scheduler methods keep untested
    forwards. Cost: it catches a dropped forward, not a new wrapper without
    one. Effort: Small.
  - **B.** Remove the default bodies of the scheduler methods and of
    `kept_stylesheet`, so that a wrapper without a forward fails to compile:
    - `ThreadWorkers` gets explicit bodies for `prefetch_tasks` and
      `capture_parallelism`, and `CaptureWorkers` for `prefetch_tasks`. They
      take these bodies from the defaults today. `CaptureWorkers` already
      writes its own `capture_parallelism`
      (`crates/mokly-cli/src/capture_workers.rs:53-58`).
    - Intentional serial implementations get explicit serial bodies: for
      example `RecordingGeneration` in
      `crates/mokly-compare/src/reuse_generation.rs` and `SerialStylesheets`
      in `crates/mokly-cli/src/serial_stylesheets.rs`.
    - Hand-written test doubles without scheduler bodies get them, such as
      `Generation` in `crates/mokly-compare/src/_tests_/scheduling/generation.rs`
      and `Serial` in `crates/mokly-graph/src/_tests_/stylesheet_workers_tests.rs`.
    - For `kept_stylesheet`, `Session` and `FrozenResources` already write a
      body. `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` get
      explicit bodies. Each can give `None`, because no capture reads through
      it. A forward there must keep the checks or the read records of that
      wrapper. The test doubles `CompleteGeneration` and `Generation` get a
      `None` body.
    - Unimock runs a trait's default body when a test sets no clause. Without
      defaults, a scheduler call with no clause panics when the test runs, not
      when it compiles. On 2026-12-03, 101 test files used
      `RenderGenerationMock` and 33 used `RenderWorkersMock`, against 91 and
      30 on 2026-12-02. A shared serial helper or explicit clauses must cover
      them.
    - Each mock test whose capture reads a stylesheet route then needs a
      `kept_stylesheet` clause. A search on 2026-12-03 found four test files
      that reach the method on a mock, and each already sets a clause:
      `crates/mokly-compare/src/_tests_/capture_styles_tests.rs`,
      `crates/mokly-compare/src/_tests_/comparison_capture_tests.rs`,
      `crates/mokly-compare/src/_tests_/capture_engine/support.rs`, and
      `crates/mokly-cli/src/_tests_/serve_changes_base_tests.rs`.
    - Update the "Wrapper forwards" section of `crates/mokly-graph/workers.md`,
      and the `kept_stylesheet` sentence under "Key Code" in
      `crates/mokly-graph/README.md`, which names its default.

    Cost: a new build error, and the test doubles above change. Effort:
    Medium.

  - **C.** An ast-grep rule under `rules/rust` that rejects an
    `impl RenderGeneration for` or `impl RenderWorkers for` block outside the
    test folders without the scheduler forwards, with an inline ignore for an
    intentional serial implementation. The rule also rejects an
    `impl RenderGeneration for` block there without a `kept_stylesheet` body.
    `CapturedGeneration`, `BaseReader`, and `RecordingGeneration` then need a
    `kept_stylesheet` body or an inline ignore. Update the same `workers.md`
    section. Cost: a new lint to maintain. Effort: Small.
  - **D.** Deny `clippy::missing_trait_methods` on the impl blocks of each
    wrapper. Each wrapper then writes every trait method that has a default
    body, so a dropped forward fails the lint. `FrozenResources` needs about
    nine new bodies: seven of `RenderGeneration` and two of
    `GeneratedResources`. Nobody counted the bodies of the other wrappers. A
    new wrapper escapes the lint, unless a rule in the
    form of C requires the attribute on it. Cost: a new lint, and more bodies
    to keep in step with each trait. Effort: Medium.
- **Left out:** A runtime guard in the defaults, because a default cannot tell
  a dropped forward from a caller that wants the serial behaviour, such as a
  mock. A test that asserts build duration, because tests must not assert
  elapsed time. A `kept_stylesheet` default that forwards through an accessor
  of the inner generation, because a wrapper that checks or records reads
  would then skip its checks. A kept text that each capture call passes
  beside the generation, because a call site that passes none fails in the
  same silent way.
- **Wider fix:** B, because it removes the silent fallback for every
  scheduler method, for `kept_stylesheet`, and for every new wrapper.
- **Previous examples:**
  `plans/follow-ups/projection-hint-forwarding-untested.md` records the same
  class of wrapper duty that fails with no sign. The four recorded cases of
  the class here are:
  - The ordered stream forwards and the indexed task forwards, both in
    `plans/follow-ups/stream-forwarders-untested.md`.
  - The `kept_stylesheet` forward of `FrozenResources`, from the review of
    2026-12-03 that the **Added** line names.
  - The two retained reads of the per-view pass session, the session that
    the per-view pass of a build with Changes reads through:
    - Before commit `b37b5e2b0`, that session kept the `None` defaults of
      `retained_document_evidence` and `retained_comparison_input`
      (`crates/mokly-graph/src/types.rs:140-148`). Nothing failed.
    - In the E2B sandbox, the #709 comparison then spent 125.6 s in
      `review.resource-graph`, and it admitted only 4,140 of 6,868 views by
      their identity.
    - That commit added both bodies, at
      `crates/mokly-graph/src/session.rs:138-145`. A local #709 build then
      spent 1.7 s in `review.resource-graph` and admitted all 6,868 views.
    - No option here would have caught this case at compile time. The
      per-view pass is a mode of `Session`, and `Session` needs a body for
      both reads in its plain mode too. So B and D only make that `None` body
      explicit.
- **Related:**
  - `plans/follow-ups/stream-forwarders-untested.md`: its forward tests are
    option A here, and B makes most of them redundant. That item can merge
    first.
  - `plans/follow-ups/projection-hint-forwarding-untested.md`: the same class,
    and its option C is the same kind of fix, a default body removed with the
    user's approval.
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class.
    The `None` default of `RenderWorkers::capture_observer`, at
    `crates/mokly-graph/src/workers.rs:108-110`, hides a dropped forward and
    drops the render count with no error. B here keeps that default, because
    the method places no work. Its option D removes the method. Neither item
    waits for the other.
  - `plans/follow-ups/retained-evidence-decodes-closure-twice.md`: the same
    class. Its option C adds a retained closure read to `RenderGeneration`
    with no default body, so that each wrapper forwards it or declines it in
    its own body. The per-view pass session must answer that read too, as the
    fourth recorded case shows. Neither item waits for the other.
  - `plans/follow-ups/comparison-identity-copies-metadata.md`: the same class.
    Its option D adds a `RenderGeneration` read for the view pass, with no
    default body. Neither item waits for the other.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: its option A
    edits the `prefetch_tasks` default body that B deletes.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C
    changes the same scheduler methods and their wrapper forwards.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: a lost
    `ThreadWorkers` override of the indexed tasks hangs its test for 300 s
    today. B makes that override required, so the loss cannot compile.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets` onto a new helper, and its stylesheet test
    uses the `Serial` double that B changes.
  - `plans/follow-ups/css-bundling-global-pool.md`: it names
    `SerialStylesheets` (`crates/mokly-cli/src/serial_stylesheets.rs:20`),
    which bundles on the calling thread through the `stylesheets` default. B
    gives that struct an explicit serial body.
  - `plans/follow-ups/background-base-render-pool.md`: it names
    `CaptureWorkers`, whose early renders in Serve reach the capture pool
    through the `prefetch_tasks` default. B gives `CaptureWorkers` an explicit
    `prefetch_tasks` body.
  - `plans/follow-ups/one-shot-root-bound-depends-on-wiring.md`: the same
    class and the same traits. Its option D adds a required root-bound method
    with no default body to `RenderGeneration` and `RenderWorkers`, the same
    kind of fix as B here. Both change every implementation of the two
    traits.
  - `plans/follow-ups/serve-preparation-compresses-stylesheets.md`: its
    option E keeps the serial `stylesheets` default that B here removes, and
    its option F adds a new `RenderWorkers` call, the case that this item
    describes.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md`: a lost
    `kept_stylesheet` forward sends every stylesheet of the capture to the
    self-compressed path at `crates/mokly-compare/src/capture_styles.rs:102`.
    No test checks the charge of that path, and option A of that item adds
    one. Neither item waits for the other.
  - `plans/follow-ups/preparation-passes-skip-cancel-check.md`: its option E
    adds a stage on the render workers and changes their wrappers. A new
    scheduler call with a default body is the case that this item describes.
    Neither item waits for the other.
  - `plans/follow-ups/capture-style-buffers-charge-length.md`: a weak link.
    Its option C changes the type of `KeptStylesheet::encoded`, which the
    `kept_stylesheet` forward of `FrozenResources` passes. Neither item waits
    for the other.
  - `plans/follow-ups/retained-evidence-decodes-closure-twice.md`: the same
    class. Its option C adds a retained closure read with a default body.
    `RecordingGeneration` must forward that read to keep the fast path and
    record the closure read.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same class. Its
    option C adds a usage read to `RenderGeneration` with a default that
    reads `render`, and `BaseReader` must forward it. Neither item waits for
    the other.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same class and the
    same wrappers. Its new pass method of `Comparison` or `RenderGeneration`
    has no default body, so that every decorator must forward it. Its work
    also removes the head capture, `CapturedGeneration`, from the reads of a
    build without Changes. Neither item waits for the other.
- **Recommendation:** B. A missing forward then cannot compile, so no wrapper
  can lose a parallel phase or the kept text of its capture in silence. D
  also fails the build on a dropped forward, but a new wrapper escapes it
  without a second rule, and each wrapper must write every default method,
  not only its forwards.
- **Action:** ask the user, because B adds a build error, which only the user
  can approve.
