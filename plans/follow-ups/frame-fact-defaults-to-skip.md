# A document record without an embed markup fact lets the writer skip the read

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`, finding 2 of review round 1.
- **Location:** `crates/mokly-compare/src/comparison_types.rs:44-48` (the two
  facts of `DocumentComparison`),
  `crates/mokly-compare/src/comparison_consumer.rs:185-202` (where
  `Consumer::consume` sets them),
  `crates/mokly-static/src/comparison_facts.rs` (the index of the facts), and
  `crates/mokly-static/src/comparison_files.rs:87` (the Skip decision of
  `write_before`).
- **Reason:** The fix changes `crates/mokly-compare`, whose changes go to the
  performance orchestrator for review before they merge, and the meaning of
  `before_embed_markup`, the field that a decision of 2026-12-02 added to
  `DocumentComparison`, first as `before_frames`, so that the writer takes
  its facts from the view comparison instead of a render.

- **Terms:**
  - **Performance orchestrator:** the agent session that runs the official
    performance checks and merges for Cal.
  - **`DocumentComparison`:** the record of one compared document in the
    comparison result: its routes, its review state, its evidence, and two
    facts about its bytes.
  - **Comparison writer:** `write_before` in
    `crates/mokly-static/src/comparison_files.rs`. It writes the before side
    of the comparison generation of `build` and `publish`.
  - **Skip path:** the writer defers an equal document by its route and
    reads it only when another before document or a copied public file
    embeds it, or when the embed scan keeps every before snapshot, its
    fallback for an address that the build cannot read.
- **Background:**
  - `same_document` is true when both sides hold the route and its two
    documents have the same bytes. `before_embed_markup` is true when the
    before document holds an `iframe`, `frame`, `embed`, `object`, or `base`
    element.
    `Consumer::consume` computes both from the two documents that it holds.
  - The writer takes the Skip path when the route is an equal document under
    its rules and `before_embed_markup` is false. So a false
    `before_embed_markup` means "a scan of this document finds nothing".
  - A route without a record gets the default fact, which is not equal, so
    the writer reads and writes it. Two records of one route merge
    `same_document` with AND and `before_embed_markup` with OR.
  - Every producer must write both fields, because `DocumentComparison` has
    no default. Today `Consumer::consume` is the only producer outside the
    tests. The test records of `crates/mokly-compare` and
    `crates/mokly-server` write `same_document: false` and
    `before_embed_markup: false`. So does the test record at
    `crates/mokly-static/src/_tests_/comparison_details_support.rs:135-136`.
    The writer tests build their records with the helper `classified` in
    `crates/mokly-static/src/_tests_/comparison/marker_support.rs`, which
    sets `before_embed_markup` from its `framed` list.
  - `documents_record_equal_bytes_on_one_route_and_before_embed_markup` in
    `crates/mokly-compare/tests/document_facts_engine_tests.rs` checks both
    facts for views and pages, also for a page with only a `base` element.
    The writer test
    `static_generation_keeps_only_different_or_required_before_documents`,
    in `crates/mokly-static/src/_tests_/comparison/marker_tests.rs`, checks
    the reads and the files for an equal view and an equal page that hold a
    frame element.
- **Problem:** The value that keeps the read is `true`, but the easy value to
  write is `false`. A new producer that proves `same_document` and writes
  `before_embed_markup: false` without a check sends an equal document with a
  frame or a `base` element to the Skip path.
- **Impact if no action:** None today. With such a producer, the writer
  never scans that document. The comparison generation then lacks the
  before documents that only it embeds, and a frame of that before pane loads
  no document. With an unresolvable `<base href>`, the generation also misses
  the fallback that keeps every before snapshot. No error shows it.
- **Root question:** How does a document record fail safe when its producer
  does not prove that a scan of the before document finds nothing?
- **Options:**
  - **A.** Change nothing. The engine test and the writer test cover the
    one producer and the writer. Effort: Small.
  - **B.** Turn the fact into a proof that permits the skip: replace
    `before_embed_markup` with `before_scan_finds_nothing`, true only when the
    comparison read the before document and found no element that loads
    another document and no `base` element. A record without the proof then
    makes the writer read.
    Change the field, `Consumer::consume`, the test records, the helper
    `classified`, which must then invert its `framed` list for every writer
    test, the merge of `comparison_facts.rs` (AND for both facts), and the
    Skip condition. Update
    `crates/mokly-compare/README.md`, `crates/mokly-static/README.md`, and
    the engine test. Effort: Small.
  - **C.** Replace both facts with one enum without a default, such as
    `BeforeDocument::Different`, `BeforeDocument::EqualWithEmbedMarkup`, and
    `BeforeDocument::EqualWithoutEmbedMarkup`, so that each producer names
    one case. This also removes the pair "not equal, with embed markup" that
    the writer never reads. Change the same files as B, and the
    same-document skip at `crates/mokly-compare/src/projection_inputs.rs:27-29`,
    which reads `same_document`. Effort: Small.
- **Left out:**
  - A debug check in the writer that renders a Skip route to look for embed
    markup. It reads each equal document again, which the change removed.
  - A test for every producer. Each new producer then needs its own test,
    while B and C remove the class.
- **Wider fix:** B. `false`, the value that a record gets without a check,
  then keeps the read, so each future producer and test record fails safe.
- **Previous examples:** None in this repository.
- **Related:**
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B picks the Write, Inspect, or Skip path of each route from the
    same facts before any read. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): its
    option B narrows the fallback that keeps every before snapshot for an
    unresolvable `<base href>`, and `before_embed_markup` then counts the
    `iframe`, `frame`, `embed`, and `object` elements only. B here turns the
    same fact into a proof that a scan finds nothing, so that proof follows
    the answer there on the `base` element. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options B and D hold a skipped document by route when
    `before_embed_markup` is false, at the same Skip decision. B here
    replaces that fact, so those options then read the proof. Neither item
    waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    its option B computes changed caller props in `Consumer::consume`,
    beside these facts, and keeps them off `DocumentComparison`. Option C
    here replaces `same_document`, which the same-document skip of the
    workspace projection reads. Neither item waits for the other.
  - [same-document-skip-comment-names-bytes-only.md](./same-document-skip-comment-names-bytes-only.md):
    the doc comment of the same-document skip, which option C here changes
    with `same_document`. Neither item waits for the other.
  - [kept-view-charge-misses-new-fields.md](./kept-view-charge-misses-new-fields.md):
    the reuse charge of Serve's kept view comparisons sums the fields of
    `DocumentComparison` by hand. Options B and C here change those fields,
    which its options must charge. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its
    Background copies the deferral by route that `before_embed_markup`
    decides, which option B here replaces. Neither item waits for the other.
- **Recommendation:** B. It is the smallest change that makes a missing
  proof read the document.
- **Action:** fix after merge, apply B, because it changes
  `crates/mokly-compare`, whose changes go to the performance orchestrator
  for review before they merge.
