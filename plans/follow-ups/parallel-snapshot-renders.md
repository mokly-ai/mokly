# Before snapshots render one at a time

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`. A design call of its plan
  dropped the parallel reads of the comparison writer on 2026-12-02. The
  agent session that runs the official performance checks and merges for Cal
  allowed the drop.
- **Location:** `crates/mokly-static/src/comparison_files.rs:75-100` (the
  document loop of `write_before`),
  `crates/mokly-static/src/comparison_deferred.rs:73-92` (the loop of
  `write_embedded`), `crates/mokly-static/src/assembly_views.rs:24-50` (the
  page writes on the ordered stream), `crates/mokly-graph/src/types.rs:215`
  (`schedule_comparison_stream`), and `docs/protocol/mokly-export.md:133-148`.
- **Reason:** On Conductive pull request #709, the case that the branch
  measured, the writer now renders no document, so the gain of this work
  shows only on pull requests whose views change.

- **Terms:**
  - **Comparison writer:** `write_before` in
    `crates/mokly-static/src/comparison_files.rs`, with its deferral in
    `crates/mokly-static/src/comparison_deferred.rs`. It writes the before
    side of the comparison generation of `build` and `publish`.
  - **Keep-all fallback:** the `retain_all` flag of `EmbeddedDocuments`, the
    embed scan in `crates/mokly-static/src/comparison_embeds.rs`. The scan
    sets it when it cannot resolve a local embed address, at line 117, or a
    `<base href>`, at line 103. `EmbeddedDocuments::check_resources`, at
    lines 37-43, sets it when an address under `mokly-generated/` names no
    planned document and no generated resource. Then
    `EmbeddedDocuments::contains`, at lines 33-35, accepts every route, so
    the writer writes every deferred route. The rule "Before Side Of A
    Build", at `docs/protocol/mokly-comparison-serving.md:102-104`, requires
    it.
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
    it again, unless the render cache still holds it.
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
- **Background:**
  - For each before route in route order, `write_before` calls the
    checkpoint of the stage writer and picks one of three paths with no read,
    at `crates/mokly-static/src/comparison_files.rs:75-90`. It takes the byte
    equality and `before_embed_markup` of each document from the view
    comparison, through `crates/mokly-static/src/comparison_facts.rs`.
    `before_embed_markup` is true when the before document holds a frame
    element, which is an `iframe`, `frame`, `object`, or `embed` element, or
    a `base` element. The writer keeps the eligibility rules of its function
    `same_document`, at `comparison_files.rs:137-173`.
    - Write: the route is not an equal document. A route without a
      comparison record takes this path too. The writer renders it, collects
      its embedded routes, and writes it.
    - Inspect: the route is an equal document whose `before_embed_markup` is
      true. The writer renders it and collects its embedded routes. It
      writes it when an earlier document or the document itself embeds it,
      because it collects the embedded routes of the document first, at
      `comparison_files.rs:92-95`. It also writes it when the keep-all
      fallback is already set, because `EmbeddedDocuments::contains` then
      accepts every route. It defers it with its bytes otherwise.
    - Skip: the route is an equal document whose `before_embed_markup` is
      false. The writer reads nothing and defers the route by its name. This
      is the Skip decision of `write_before`,
      `if equal && !fact.before_embed_markup`, at line 87.
  - After the documents, the writer copies the before resources and the
    public files, at `comparison_files.rs:101-122`. It scans each public file
    that can be a document for its embedded routes. Then
    `EmbeddedDocuments::check_resources`, at line 123, checks the addresses
    under `mokly-generated/` for the keep-all fallback. Then
    `write_embedded`, at
    `crates/mokly-static/src/comparison_deferred.rs:67-97`, writes each
    deferred route that `EmbeddedDocuments::contains` accepts, at line 74: a
    route that a before document or a copied public file embeds, or every
    deferred route under the keep-all fallback. It renders a Skip route at
    that time, at lines 87-90.
  - The writer renders one document at a time: `generation.render` at
    `comparison_files.rs:91` and `comparison_deferred.rs:88`. A checkpoint
    comes before each one. When the before generation is the base capture, a
    kept view restores, and each other view renders through the source of
    the capture, on the calling thread. A base without a capture renders each
    document on one worker of the pool, through `pool.install` at
    `crates/mokly-graph/src/workers.rs:234-238`, while the calling thread
    waits.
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
  - `docs/protocol/mokly-export.md:133-148` is the memory rule of output
    assembly. Assembly holds at most twice the worker count of rendered
    views, which wait for their turn in route order, at lines 135-136. The
    comparison output holds at most 16 MiB of before documents that repeat a
    current document, at lines 136-139.
  - On Conductive pull request #709, each side has 6,868 documents, and the
    base capture keeps 986. A build of #709 at commit `88c63463a`, without
    timings, wrote a comparison generation of 638 files and no before
    document. That writer wrote the before document of each route that is
    not equal to its current page under its rules. So all 6,868 before
    documents equal their current pages. None of the 6,868 current pages of
    that build holds an `iframe`, `frame`, `object`, `embed`, or `base`
    element, so no before document holds one either.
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
      documents. That commit sent each equal route whose before document
      holds no frame element to the Skip path, through a fact then named
      `before_frames`. Commit `4719edf23` renamed the fact
      `before_embed_markup` and made it count the `base` element too. No
      current page of #709 holds either element. So until 2026-12-03, every
      route of #709 took the Skip path, and the writer rendered none. Since
      2026-12-03, `write_before` does not run on #709. #709 has no comparable
      or removed entry, and such a build writes no file into its comparison
      generation.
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
- **Problem:** The writer renders each before document that it needs one at
  a time, while the other workers wait. On a pull
  request whose views all change on Conductive, that is up to 5,882 renders,
  about 200 s.
- **Impact if no action:** A build or a publish of a large pull request with
  many changed views keeps the time that parallel reads would save: about a
  sixth of the render time of the writer, about 33 s of 200 s on Conductive.
- **Root question:** How does the writer render the before documents that it
  needs as fast as the workers allow, within the memory rule of output
  assembly?
- **Options:**
  - **A.** Change nothing. The writer keeps one render at a time. It renders
    an equal document only when the document holds a frame element or a
    `base` element, when a reader embeds it, or when the keep-all fallback
    keeps every deferred route. Commit `10379ccb7` began this rule for frame
    elements, and commit `4719edf23` added the `base` element. So a pull
    request with few changed views renders few before documents, unless the
    keep-all fallback applies. Effort: Small.
  - **B.** Read through the ordered stream of the before generation, in two
    passes, as the page writes do.
    - First pick the path of each route and set the `sameDocument` marker on
      the calling thread, with no read, as today.
    - The first pass reads each route that the Skip decision of
      `write_before` does not defer by its name: a route that is not an equal
      document, or an equal document whose `before_embed_markup` is true,
      because it holds a frame element or a `base` element. These are the
      Write and Inspect routes. Its consumer collects the embedded routes,
      and it writes or defers each document, in route order.
    - The second pass starts after the public files and
      `EmbeddedDocuments::check_resources`. It reads each unread deferred
      route that `EmbeddedDocuments::contains` accepts: a route that a before
      document or a copied public file embeds, or every deferred route under
      the keep-all fallback. That fallback has three triggers, under "Before
      Side Of A Build" in `docs/protocol/mokly-comparison-serving.md:102-104`:
      a local embed address that the scan cannot resolve, a `<base href>`
      that it cannot resolve, and an address under `mokly-generated/` that
      names no planned document and no generated resource. The answer of
      `contains` is complete only after the last document, the last public
      file, and that check.
    - Both passes call these two decisions unchanged: the Skip decision of
      `write_before` and `EmbeddedDocuments::contains`. Neither pass copies a
      case of them, so each pass reads the routes that the writer reads
      today, also after a later change to these rules.
    - Consume each pass in route order, so the files, the `sameDocument`
      marker, the deferral, and the first error stay as today.
    - Through the base capture, a stream read still restores a kept view
      without a render. The capture forwards `schedule_comparison_stream` to
      its source, at `crates/mokly-compare/src/capture_generation.rs:127-133`,
      and each read of a task goes through the `render` of the capture, which
      restores a kept view, at `capture_generation.rs:173-186`.
    - Keep the error mapping of `graph`: `InputsChanged` stays
      `InputsChanged`, and every other graph error is a render error.
    - Skip each read that has not started after a failed write or a
      cancelled command, as the page writes do.
    - Fail a stream that ends before it supplies every document with
      `IncompleteDocuments`.
    - Hold at most twice the worker count of rendered documents, under
      `docs/protocol/mokly-export.md:135-136`. A deferred Skip route keeps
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
    - Keep these tests passing with their assertions. They guard the two
      decisions and the facts that the decisions read:
      - `static_generation_keeps_only_different_or_required_before_documents`,
        in `crates/mokly-static/src/_tests_/comparison/marker_tests.rs`: the
        exact before reads, the kept files and their bytes, and the markers,
        for equal documents with a frame element, Skip routes that a before
        document or a copied public file embeds, and Skip routes that
        nothing embeds.
      - `unresolved_local_addresses_keep_all_buffered_and_spilled_documents`,
        in `crates/mokly-static/src/_tests_/comparison/embed_tests.rs`: the
        keep-all fallback writes the bytes of every buffered, spilled, and
        unread deferred document. Its cases are a copied public file with
        each trigger, and an equal generated page whose only embed markup is
        a `<base href>` that the scan cannot resolve.
      - `absent_generated_and_authored_resources_keep_the_missing_route`, in
        `crates/mokly-static/src/_tests_/comparison/capture_tests.rs`: a
        build that fails at a missing generated resource or a missing public
        file names that path. The writer reads a Skip route that an earlier
        document embeds only after the generated resources and the public
        files, so the strict mock fails an earlier read.
      - `documents_record_equal_bytes_on_one_route_and_before_embed_markup`,
        in `crates/mokly-compare/tests/document_facts_engine_tests.rs`: the
        comparison sets `before_embed_markup` for a frame element, and for a
        page whose only such markup is a `base` element.
    - The writer tests change in three places, because their strict mocks of
      the before generation have no `schedule_comparison_stream` clause. The
      three places serve 15 tests in
      `crates/mokly-static/src/_tests_/comparison/`: 1 in `marker_tests.rs`,
      6 in `embed_tests.rs`, 2 in `capture_tests.rs`, and 6 in
      `output_tests.rs`.
      - The helper `generation` in `marker_support.rs`, through
        `generation_with_public_files`, answers each document read through
        `render` alone.
      - The helper `result` in `support.rs` also has no stream clause. The
        tests of `output_tests.rs` use it.
      - `capture_tests.rs` requires a cancellation check before each read,
        so each read of the stream keeps that check.
      - `marker_route_tests.rs`, with 1 test, builds its own strict mock of
        the before generation, with no `render` clause and no stream clause.
        It changes too if a pass calls the stream when it has no route to
        read.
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
    worker count, at `crates/mokly-graph/src/comparison_stream.rs:48`.
  - `schedule_comparison_tasks` with one result slot for each route. It holds
    each result until the last task ends, so memory grows with the number of
    documents, against `docs/protocol/mokly-export.md:133-148`.
  - A larger base capture bound. Memory then grows with the catalogue.
    Keeping every Conductive view needs about 256 MiB × 6,868 / 986, about
    1.75 GiB.
  - Render and write the before documents during the view comparison. This
    changes the stage order that the [capture contract](../../docs/protocol/mokly-comparison-capture.md)
    keeps. The [strict rule](../../docs/protocol/mokly-build-warnings.md#strict-mode)
    permits private stage writes and stops installation on a counted warning.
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
  - [frame-fact-defaults-to-skip.md](./frame-fact-defaults-to-skip.md): its
    option B replaces `before_embed_markup` with a proof that permits the
    Skip path, so that a record without the proof makes the writer read. B
    here calls the Skip decision of `write_before` unchanged, so its first
    pass follows that change. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): its
    option B narrows the keep-all fallback for an unresolvable
    `<base href>`, and `before_embed_markup` then counts frame elements
    only. B here calls both decisions unchanged, so its passes follow that
    change. The cases that this item copies then change with it. Neither
    item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): it
    changes the hold of `DeferredDocuments`. Its option C spills into one
    unnamed scratch file, and its option E removes the byte hold and reads
    each retained document again after the scan. Under E, the second pass of
    B here also reads the Inspect routes that the scan keeps late. Neither
    item waits for the other.
  - [capture-restores-skip-cancel-check.md](./capture-restores-skip-cancel-check.md):
    both items rely on the cancellation check before each read of the
    writer, and both change the strict test helpers `result` and
    `generation`. Its option D reads the base through `BaseReader`, so the
    stream of B here then goes through the forward of that reader, at
    `crates/mokly-compare/src/base_reader.rs:220-230`. Neither item waits for
    the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same cause in the workspace projection, which reads the same changed
    base views before the writer. For a view that the base capture dropped,
    that read composes the document unless the render cache still holds it,
    and puts it in that cache, and the writer's render reuses it while the
    cache still holds it. For a kept view, that read decodes usage from the captured document facts,
    and the writer restores the document. Its option B removes those reads,
    so the writer then composes each dropped view that the cache does not
    hold, and the two items affect each other's gain. Neither item waits for
    the other.
  - [render-document-span-counts-cache-hits.md](./render-document-span-counts-cache-hits.md):
    its Location names the Terms sentence above about the reads of a view
    that the capture does not keep. Neither item waits for the other.
  - [measurement-workload-proof-count.md](./measurement-workload-proof-count.md):
    a rule that each measurement shows a count of the changed path. A
    measurement of this item needs a workload whose views change. Neither
    item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): it
    measures the copies of the before resources, the public files, and the
    viewer faces, which option B here keeps on the calling thread. A fix
    there changes those loops. Neither item waits for the other.
- **Recommendation:** B. It reuses the ordered stream of the page writes,
  keeps the files, the `sameDocument` marker, and the first error, and saves
  about a sixth of the render time of a pull request whose views change.
- **Action:** fix after merge, apply B, because the branch that found it
  dropped the parallel reads on 2026-12-02, and the gain shows only on pull
  requests whose views change.
