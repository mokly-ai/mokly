# Before snapshots render one at a time

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`. A design call of its plan
  dropped the parallel reads of the comparison writer on 2026-12-02. The
  agent session that runs the official performance checks and merges for Cal
  allowed the drop.
- **Location:** `crates/mokly-static/src/comparison_files.rs:44-69` (the
  document loop of `write_before`),
  `crates/mokly-static/src/comparison_deferred.rs:74-93` (the loop of
  `write_embedded`), `crates/mokly-static/src/assembly_views.rs:24-50` (the
  page writes on the ordered stream), `crates/mokly-graph/src/types.rs:215`
  (`schedule_comparison_stream`), and `docs/protocol/mokly-export.md:131-146`.
- **Reason:** On Conductive pull request #709, the case that the branch
  measured, the writer now renders no document, so the gain of this work
  shows only on pull requests whose views change.

- **Terms:**
  - **Comparison writer:** `write_before` in
    `crates/mokly-static/src/comparison_files.rs`, with its deferral in
    `crates/mokly-static/src/comparison_deferred.rs`. It writes the before
    side of the comparison generation of `build` and `publish`.
  - **Ordered stream:** `RenderGeneration::schedule_comparison_stream`, at
    `crates/mokly-graph/src/types.rs:215`. On the worker pool,
    `comparison_stream::parallel`, at
    `crates/mokly-graph/src/comparison_stream.rs:38-70`, renders a window of
    twice the worker count, and the calling thread consumes each index in
    order.
  - **Base capture:** the bounded in-memory store of the base side's rendered
    views, with a bound of 256 MiB, `DEFAULT_BASE_CAPTURE_BYTES` in
    `crates/mokly-compare/src/capture_weight.rs:9`. A read of a view that it
    keeps restores the view without a render. A read of another view renders
    it again.
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
- **Background:**
  - For each before route in route order, `write_before` calls the
    checkpoint of the stage writer and picks one of three paths with no read,
    at `crates/mokly-static/src/comparison_files.rs:44-59`. It takes the byte
    equality and the frame elements of each document from the view
    comparison, through `crates/mokly-static/src/comparison_facts.rs`. It
    keeps the eligibility rules of `same_document`.
    - Write: the route is not an equal document. A route without a
      comparison record takes this path too. The writer renders it, collects
      its embedded routes, and writes it.
    - Inspect: the route is an equal document whose before document holds an
      element that loads another document. The writer renders it and
      collects its embedded routes. It writes it when an earlier document or
      the document itself embeds it, because it collects the embedded routes
      of the document first, at `comparison_files.rs:61-64`. It defers it
      with its bytes otherwise.
    - Skip: the route is an equal document without such an element. The
      writer reads nothing and defers the route by its name.
  - After the documents, the writer copies the before resources and the
    public files, at `comparison_files.rs:70-93`. It scans each public file
    that can be a document for its embedded routes. Then `write_embedded`, at
    `crates/mokly-static/src/comparison_deferred.rs:68-98`, writes each
    deferred route that a before document or a copied public file embeds. It
    renders a Skip route at that time, at lines 88-91.
  - Each render of the writer runs on the calling thread, one at a time:
    `generation.render` at `comparison_files.rs:60` and
    `comparison_deferred.rs:89`. A checkpoint comes before each one. When the
    before generation is the base capture, a kept view restores, and only
    the other views render.
  - Since #639, commit `d2155653a` of 2026-12-01, the page writes of static
    assembly read through the ordered stream, in
    `crates/mokly-static/src/assembly_views.rs:24-50`. `Reads::run`, at
    lines 79-89, skips a read that has not started after a failed write or a
    cancelled command. The consumer calls the checkpoint before each write,
    at line 119. A stream that ends early fails with
    `InternalError::IncompleteDocuments`, at lines 46-48.
  - The page writes map every failed read to `Error::Render`, at
    `assembly_views.rs:123-126`. The writer maps a graph error through
    `graph`, at `comparison_files.rs:20-28`. `InputsChanged` stays
    `InputsChanged`, and every other graph error is a render error.
  - `docs/protocol/mokly-export.md:131-146` is the memory rule of output
    assembly. Assembly holds at most twice the worker count of rendered
    views, which wait for their turn in route order, at lines 133-134. The
    comparison output holds at most 16 MiB of before documents that repeat a
    current document, at lines 134-136.
  - On Conductive pull request #709, each side has 6,868 documents, and the
    base capture keeps 986. A build of #709 at commit `88c63463a`, without
    timings, wrote a comparison generation of 638 files and no before
    document. That writer wrote the before document of each route that is
    not equal to its current page under its rules. So all 6,868 before
    documents equal their current pages. None of the 6,868 current pages of
    that build holds an `iframe`, `frame`, `object`, or `embed` element, so
    no before document holds one either.
  - The measurements of 2026-12-02 used a 4 vCPU, 7.9 GB computer, with
    `--debug-timings` and cold caches, on #709.
    - At commit `08d1344de`, the writer read no head document, and it read
      every before document. The `review.capture` span of
      `comparison_output::append` took 200 s. The document reads took 193 s:
      986 restores from the base capture, and 5,882 renders on a sidecar,
      one at a time. The resources, the public files, the faces, the
      previews, and the details took about 7 s.
    - Before commit `10379ccb7`, the writer also read the head document of
      each eligible route. Its `review.capture` span took 370 s and made
      11,764 sidecar renders: 5,882 before documents and 5,882 head
      documents. Since that commit, an equal route without a frame element
      takes the Skip path. So on #709 every route takes the Skip path, and
      the writer renders none.
    - One render at a time kept 59 % of the 4 CPUs busy, because the core
      composes while the sidecar renders.
    - The page writes, on the ordered stream, reached a render concurrency
      of 1.50 with 71 % of the CPUs busy: 28 ms of wall time per render,
      against 34 ms one at a time.
  - So parallel reads would save about a sixth of the render time of the
    writer. They would save at most about two fifths, because one render at
    a time already keeps 59 % of the CPUs busy.
  - A pull request whose views all change on Conductive would render up to
    5,882 before documents, the views that the base capture does not keep.
    That is about 200 s timed, one at a time.
- **Problem:** The writer renders each before document that it needs on the
  calling thread, one at a time, while the other workers wait. On a pull
  request whose views all change on Conductive, that is up to 5,882 renders,
  about 200 s.
- **Impact if no action:** A build or a publish of a large pull request with
  many changed views keeps the time that parallel reads would save: about a
  sixth of the render time of the writer, about 33 s of 200 s on Conductive.
- **Root question:** How does the writer render the before documents that it
  needs as fast as the workers allow, within the memory rule of output
  assembly?
- **Options:**
  - **A.** Change nothing. The writer keeps one render at a time. Since commit
    `10379ccb7`, an equal document renders only when it holds an element
    that loads another document, or when a reader embeds it. So a pull
    request with few changed views renders few before documents. Effort:
    Small.
  - **B.** Read through the ordered stream of the before generation, in two
    passes, as the page writes do.
    - First pick the path of each route and set the `sameDocument` marker on
      the calling thread, with no read, as today.
    - The first pass reads the Write and Inspect routes. Its consumer
      collects the embedded routes, and it writes or defers each document, in
      route order.
    - The second pass starts after the public files. It reads the Skip
      routes that a before document or a copied public file embeds. The set
      of embedded routes is complete only after the last document and the
      last public file.
    - Consume each pass in route order, so the files, the `sameDocument`
      marker, the deferral, and the first error stay as today.
    - Keep the error mapping of `graph`: `InputsChanged` stays
      `InputsChanged`, and every other graph error is a render error.
    - Skip each read that has not started after a failed write or a
      cancelled command, as the page writes do.
    - Fail a stream that ends before it supplies every document with
      `IncompleteDocuments`.
    - Hold at most twice the worker count of rendered documents, under
      `docs/protocol/mokly-export.md:133-134`. A deferred Skip route keeps
      its name, not its bytes.
    - Keep the before resources, the public files, the viewer faces, the
      removed previews, and the details on the calling thread, in their
      present order. They took about 7 s of the 200 s span on Conductive.
    - Put the reads in a new module of `crates/mokly-static`, and update the
      "Key Code" section of `crates/mokly-static/README.md`.
    - Write the tests first, and see each one fail. Test the route order when
      renders finish out of order, and the first error in route order for
      every completion order of two failures. Test `InputsChanged` mapped as
      today, no new read after a failed write or a cancel, and
      `IncompleteDocuments` for a stream that ends early. Test two reads that
      overlap on two real workers. Copy these cases from the page writes, in
      `crates/mokly-static/src/_tests_/assembly_views_tests.rs` and
      `crates/mokly-static/src/_tests_/assembly_views_stop_tests.rs`.
    - Three writer tests change, because their strict mocks of the before
      generation have no `schedule_comparison_stream` clause. The helper
      `generation` in
      `crates/mokly-static/src/_tests_/comparison/marker_support.rs` answers
      each document read through `render` alone, at lines 139-143. The helper
      `result` in `crates/mokly-static/src/_tests_/comparison/support.rs` also
      has no stream clause.
      `crates/mokly-static/src/_tests_/comparison/capture_tests.rs` requires
      a cancellation check before each read, so each read of the stream keeps
      that check.
    - It saves about a sixth of the render time, and at most about two
      fifths. Effort: Medium.
  - **C.** Keep one render at a time, and wait for a store that makes each
    render a store read. Option B of
    `plans/follow-ups/head-capture-overflow-renders-twice.md` writes each
    view that the head capture drops to a private disk store for one build,
    so that a later read restores it. The same store for the base capture
    would turn each before render of the writer into a restore. That item
    waits for the user, because each of its fixes changes requirements of a
    protocol doc. Until then, every before render stays one at a time.
    Effort: Small here, and Large in that item.
- **Left out:**
  - An unordered parallel batch. It changes which error a build with two
    failures reports.
  - A window of the writer's own. The ordered stream already applies the
    worker count and the sidecar capacity.
  - `schedule_comparison_tasks` with one result slot for each route. It holds
    each result until the last task ends, so memory grows with the number of
    documents, against `docs/protocol/mokly-export.md:131-146`.
  - A larger base capture bound. Memory then grows with the catalogue.
    Keeping every Conductive view needs about 256 MiB × 6,868 / 986, about
    1.75 GiB.
  - Render the before documents during the view comparison, and write them
    then. The comparison runs before any output write, and with `--strict` a
    warning fails the build before any write, under
    `docs/protocol/mokly-export.md:128-129`.
- **Wider fix:** None. The ordered stream is already the shared way to read
  in parallel and consume in order.
  [ordered-results-helper.md](./ordered-results-helper.md) holds the shared
  result store that each stream consumer writes today.
- **Previous examples:** #639, commit `d2155653a` of 2026-12-01, moved the
  page writes of static assembly from one render at a time to the ordered
  stream.
- **Related:**
  - [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md):
    option C here waits for its option B, a disk store of the views that the
    head capture drops, applied to the base capture too. With B here, such a
    store turns the parallel reads into restores. B here does not wait for
    that item.
  - [ordered-stream-jobs-skip-cancel-check.md](./ordered-stream-jobs-skip-cancel-check.md):
    its option C moves the cancel skip and the stop skip of queued jobs into
    the shared scheduler, and removes them from `Reads::run`. B here writes
    the same skips in its task until then, and C there removes them too.
    Neither item waits for the other.
  - [ordered-results-helper.md](./ordered-results-helper.md): its helper
    would own the in-order result store that B here writes for its stream,
    as `assembly_views.rs` does. Neither item waits for the other.
  - [page-write-window-head-of-line.md](./page-write-window-head-of-line.md):
    B here uses the same window of twice the worker count, so one slow
    document also stops new reads of the writer. B here consumes in route
    order, for the first error and the deferral of the writer, so the
    completion-order writes that that item recommends do not carry over to
    it. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options change which before documents the writer keeps and defers. B
    here changes how the writer reads them, in the same document loop of
    `write_before`. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C replaces the embed scan of the document loop of `write_before`,
    which B here moves into the consumer of the stream. Neither item waits
    for the other.
  - [stream-forwarders-untested.md](./stream-forwarders-untested.md): B here
    calls `schedule_comparison_stream` of the before generation. The base
    capture forwards that call to its source, at
    `crates/mokly-compare/src/capture_generation.rs:127-133`, and the session
    forwards it to the workers, at `crates/mokly-graph/src/session.rs:181-187`.
    When a forward is lost, the trait default reads one document at a time
    with no sign. That item tests these forwards. Neither item waits for the
    other.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same `write_before`. B here keeps its resource and public file copies on
    the calling thread, and that item changes those copies. Neither item
    waits for the other.
- **Recommendation:** B. It reuses the ordered stream of the page writes,
  keeps the files, the `sameDocument` marker, and the first error, and saves
  about a sixth of the render time of a pull request whose views change.
- **Action:** fix after merge, apply B, because the branch that found it
  dropped the parallel reads on 2026-12-02, and the gain shows only on pull
  requests whose views change.
