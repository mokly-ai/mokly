# Closures skip catalogue documents that a pane embeds

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Large (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from round 2 of the review of branch
  `calummoore/startup-performance-optimization`: an outside-scope note,
  finding 3, and a new problem of its check. Updated on 2026-12-02, when the
  branch `calummoore/comparison-copies-by-reference-nvrk` gave the static
  build its own scan of embedded documents. Updated again on 2026-12-02 after
  the review of that branch: the scan reads copied public files of any name
  and counts `frame[src]`, and option C names the lowercase HTML test of the
  closure. Updated again on 2026-12-02 after round 2 of that review: the scan
  reads each file and address as a browser does, and the build keeps every
  before snapshot for a local address that the scan cannot resolve.
- **Location:** `crates/mokly-graph/src/closure_walk.rs:75-79`,
  `crates/mokly-server/src/comparison_capture.rs:182`,
  `crates/mokly-server/src/comparison_files.rs:84-100`,
  `crates/mokly-static/src/comparison_embeds.rs:14`,
  `crates/mokly-static/src/comparison_pass_files.rs:55-61` (the scan of each
  before document in `BeforeFiles::write`),
  `crates/mokly-static/src/comparison_files.rs:48` (the scan of each copied
  public file), and `docs/protocol/mokly-public-closure.md:59-62`.
- **Reason:** The recommended option C changes the closure rule of
  `docs/protocol/mokly-public-closure.md:59-62`, which needs a user
  decision, and nobody reproduced the gap in Serve.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Catalogue document:** a document that Mokly renders for a screen,
    component, page, or Markdown entry, under `static/mokly-generated/`.
  - **Closure:** the set of resources that one document loads, which the
    graph walks from the document's HTML and CSS.
  - **Selected generation:** the comparison files that Serve captures when
    a reviewer opens a comparison of one entry. It holds both snapshot
    sides.
  - **Pane:** one side of a comparison. The viewer presents the pane's
    document in a frame, with its addresses resolved on that side.
  - **View pass:** the step of `mokly build` and `mokly publish` with
    Changes that reads, compares, and writes each view at its own turn,
    under `docs/protocol/mokly-build-pass.md`.
- **Background:**
  - A screen can embed another catalogue document through `iframe`,
    `object`, or `embed`. `crates/mokly-graph/tests/url_tests.rs:91` tests
    an iframe embed. `crates/mokly-compare/src/css_documents.rs:54` treats
    all three elements as embedding.
  - The closure walk skips a target that is a catalogue document, at
    `crates/mokly-graph/src/closure_walk.rs:75-79`. The rule "The walk stops
    at a catalogue page link" in `docs/protocol/mokly-public-closure.md:59-62`
    keeps one closure from rendering the whole catalogue. That reason holds
    for navigation links, but a pane loads an embedded document.
  - Serve's selected capture copies each requested document and the edges
    of its closure, at `crates/mokly-server/src/comparison_capture.rs:182`.
    So it never stores an embedded catalogue document.
  - A request for a missing snapshot file renders it on demand only for
    the before side of a removed entry, at
    `crates/mokly-server/src/comparison_files.rs:84-100`.
  - On 2026-12-01, on the smaller catalogue JSON branch, a static build
    wrote every document to both sides. On 2026-11-28 the user decided to keep only the before files that
    a reader opens. "Before Side Of A Build" of
    `docs/protocol/mokly-comparison-serving.md` states that rule, and
    [unread-comparison-snapshots.md](./unread-comparison-snapshots.md)
    builds it. On 2026-12-02, #667 implemented the static embed
    retention below, and it kept both Serve sides, which
    [an earlier item](https://github.com/mokly-ai/mokly/blob/c55ee81fdb8e61a2a5a8cde724c4dc07eb6bb4d6/plans/follow-ups/skip-equal-before-snapshots.md)
    had proposed to change.
  - A static build in which nothing compares and no entry is removed writes
    no generation file, under
    [Before Side Of A Build](../../docs/protocol/mokly-comparison-serving.md#before-side-of-a-build).
    That rule applies first. Each retention exception in the next bullet
    applies only in a generation that holds a file.
  - A static build writes no after snapshot. It skips the before snapshot of
    a view, page, or Markdown document whose entry has the same path and kind
    on both sides and whose before bytes equal its current page, under
    `same_document` at `crates/mokly-static/src/comparison_files.rs:68-104`.
    An eligible equal view gets `sameDocument: true` even when a reader
    needs its before snapshot. In a generation that holds a file, moved,
    case-renamed, and removed entries keep every before snapshot. The build
    also keeps each document that a before
    document or a copied public file loads in a nested frame at any depth,
    as a browser reads that file: the `srcdoc` document, or else the `src`, of
    an HTML `iframe`, the `src` of a `frame` or an `embed`, or the `data` of
    an `object`. It resolves each address as a browser and a static host
    do, directory indexes included. When it cannot resolve a local embed
    address or `<base href>`, or an address under `mokly-generated/` names
    no planned document and no generated resource, it keeps every before
    snapshot. `docs/protocol/mokly-comparison-serving.md:103-104` and
    `:112-121` require this for each document that a kept document, or a
    public file that a kept document reaches, embeds.
  - The static build finds these documents with its own scan,
    `EmbeddedDocuments` in `crates/mokly-static/src/comparison_embeds.rs`,
    separate from the closure:
    - From #671 on 2026-12-02 until the view pass of #734, the writer took
      byte equality from the comparison facts and read no head document.
    - In the view pass, `ViewOutput::write` compares the before bytes and
      the current bytes of each view, at
      `crates/mokly-static/src/assembly_pass.rs:85-87`.
    - `BeforeFiles::write` scans each before document that differs, and each
      equal one with an element that can load another document or a `base`
      element, at `crates/mokly-static/src/comparison_pass_files.rs:55-61`.
    - It writes each differing document at once, and it holds the bytes of
      each equal one until the scan ends, at lines 65-71.
    - `BeforeFiles::close` scans each copied public file, at
      `crates/mokly-static/src/comparison_files.rs:48`. Then it writes the
      held documents that the scan requires, at
      `crates/mokly-static/src/comparison_deferred.rs:37-52`.
    - No before document renders again.
  - The scan reads each copied public file through
    `mokly_html::delivered_document::read`,
    in `crates/mokly-html/src/delivered_document.rs`. It checks the asset
    types in `imported_content_type` at `crates/mokly-content-types/src/lib.rs:45-50`
    first, then the `mime_guess` type of the path. HTML types and files of
    unknown type get the HTML parse. XML types, `text/xml`, `application/xml`,
    and every `+xml` type, get the HTML parse and also an XML parse. Every other known
    type is skipped, because no browser renders it as markup. The reader
    decodes a UTF-8 or UTF-16 byte-order mark.
  - `static_generation_keeps_only_different_or_required_before_documents`
    in `crates/mokly-static/src/_tests_/comparison/marker_tests.rs:34` and
    the tests of `crates/mokly-static/src/_tests_/comparison/embed_tests.rs`
    test the scan. So static comparisons still show embedded documents.
  - The skip also comes before the evidence record at
    `crates/mokly-graph/src/closure_walk.rs:85`. So a change to an embedded
    document records no resource evidence for the host view.
- **Problem:** In Serve, a comparison pane that embeds a catalogue document
  requests a snapshot file that the selected generation does not hold. The
  static build avoids that gap only through its own scan of embed targets,
  a second list beside the closure.
- **Impact if no action:** Serve comparison panes show an empty frame where
  the embedded document belongs. Changes can also show a host view as
  Unmodified when only its embedded document changed.
- **Root question:** How does each comparison generation keep every file
  that a pane loads, including the catalogue documents that it embeds?
- **Options:**
  - **A.** Change nothing. Serve panes keep the empty frame, and Changes
    keeps missing the evidence of embedded documents. Effort: Small.
  - **B.** In Serve's selected capture, also copy each catalogue document
    that a captured document embeds, on the same side and transitively,
    with its closure. Serve cannot call the static build's scan:
    `comparison_embeds` is private to `mokly-static`, and `mokly-server` does
    not depend on `mokly-static`. So B needs a second scan in Serve, or a
    move of the scan to a crate that both use. The Changes evidence gap
    stays. Effort: Medium (estimate).
  - **C.** Let the closure record each embedding edge to a catalogue
    document, by element kind, and keep stopping at navigation links. Serve
    capture, Changes evidence, and the static output then use one list of
    what a pane loads for the files that the closure walks, in place of the
    static build's own scan in `crates/mokly-static/src/comparison_embeds.rs`
    for those files. This changes
    the closure rule of `docs/protocol/mokly-public-closure.md`. The closure
    reads a public file as HTML only when its name ends in lowercase `.html`
    or `.htm`, at `crates/mokly-graph/src/resource_edges.rs:27`. So C alone
    brings back a loss that the static scan fixed: an equal catalogue page
    that only a public wrapper such as `bridge.HTML` or `bridge.shtml` embeds
    loses its before snapshot, and the wrapper's nested frame shows a
    missing page in the before pane. C needs the fix of
    [mixed-case-public-html.md](./mixed-case-public-html.md) first: its
    option E, or its option D or its option C with `.shtml` in its list. Its
    option C adds one case-insensitive test of the file kind, with its own
    list of extensions, in a shared crate. Its option D adds a shared
    file-kind lookup based on `delivered_content_type`, which checks the
    shared media types before the `mime_guess` fallback. Its option B
    leaves `.shtml` files unwalked. The closure also needs the
    address rules and the decoding of the static scan, which that option E
    gives: today the walk fails the build on a directory or padded address,
    and it reads public HTML as UTF-8. The writer keeps the fallback of the
    scan for an address that the closure cannot resolve. Even after that
    option E, the closure walk reads only HTML documents, XHTML included, and
    stylesheets. The static reader, `mokly_html::delivered_document::read`,
    also reads the other XML types, such as `.xml`, `.svg`, and `.gml` files,
    and files of unknown type. So C must keep the static reader for the
    files that the walk does not read, or it drops the before snapshots that
    `crates/mokly-static/src/_tests_/comparison/embed_tests.rs:71-92` keeps
    today, for `prefixed.xml`, `prefixed.gml`, `foreign-object.svg`,
    `html-fallback.xml`, and `wrapper.unknown-format`. Effort: Large
    (estimate).
- **Left out:** A new build error for embedded catalogue documents. It
  breaks an input that `url_tests.rs:91` tests.
- **Wider fix:** C. One list of loaded files serves Serve, the Changes
  evidence, and the static writer for every file that the closure walks.
  The static reader stays only for the other XML types and the files of
  unknown type.
- **Previous examples:** `crates/mokly-compare/src/css_documents.rs:54-80`
  reads `iframe[src]`, `object[data]`, `embed[src]`, and `srcdoc` itself, to
  match stylesheets in embedded documents, beside the closure.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md):
    each of its options keeps the embedded documents, and its options B and
    C can use the list that option C here records.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): both
    items change the scan fallback in
    `crates/mokly-static/src/comparison_embeds.rs`. Its option B keeps every
    before snapshot for an unresolvable `<base href>` only when an embed
    address of the same document resolves against it. Option C here keeps
    the fallback for an address that the closure cannot resolve. Neither
    item waits for the other.
  - [duplicate-head-closure-walk.md](./duplicate-head-closure-walk.md): the
    closure read of Serve's selected capture at
    `crates/mokly-server/src/comparison_capture.rs:178`. Option B here
    changes the loop at line 182 after that read, and option C changes the
    closure walk. Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the closure's
    lowercase HTML test at `crates/mokly-graph/src/resource_edges.rs:27` and
    `crates/mokly-graph/src/closure_target.rs:69`. Option C here waits for
    its option E, or its option D, or its option C with `.shtml` in its
    list, or it drops the nested pages of mixed-case public wrappers. Only
    its option E also gives the closure the address rules and the decoding
    of the static scan.
  - [background-base-render-pool.md](./background-base-render-pool.md): it
    names `capture_side` in `crates/mokly-server/src/comparison_capture.rs`,
    the function whose loop at line 182 option B here changes. Neither item
    waits for the other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    the CSS evidence reads embedded documents with its own element rule, at
    `crates/mokly-compare/src/css_documents.rs:54-70`, which leaves out
    `frame` and reads `srcdoc` on `object` and `embed`. The static writer
    and comparison facts share `source_attribute` in
    `crates/mokly-html/src/embeds.rs`. Its option C extends that rule to
    give the document that a browser loads for each element. Option C here
    can use it for its edges "by element kind". Neither item waits for the
    other.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): its
    option C uses the embedding edges of option C here, so that the writer
    copies base public files with no scan of its own. That option waits for
    the answer here, and the other options of each item do not wait.
  - [stage-entries-before-install.md](./stage-entries-before-install.md):
    the same hold of equal before documents and its spill. Under option C
    here, the view pass still learns each embedding edge only at the turn of
    the view that holds it. A later document or a copied public file can
    still embed an earlier document, so the hold, the spill, and that item's
    fix stay. Neither item waits for the other.
  - [css-documents-reference-table.md](./css-documents-reference-table.md):
    the same stylesheet reader, `crates/mokly-compare/src/css_documents.rs`,
    which the Background and **Previous examples** here cite. Its options B
    and C give one table or one walk of the documents that each element
    loads. Option C here records each embedding edge by element kind.
    Neither item waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: a weak link, the
    same embed scan of `BeforeFiles::write` and the same `same_document`
    function, whose equality input that item changes.
  - `plans/follow-ups/comparison-reads-bypass-side-permits.md`: the same
    embeds. Its option D scans the generated documents that a view embeds
    inside the slot reads of the view pass, so one list of embeds, such as
    the edges that option C here records, can serve both.
  - [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md):
    on 2026-12-01 this item's effort was aligned with the Large estimate of C.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its skip
    list needs the resources that each before resource reaches. The list of
    what a pane loads, in option C here, can give them. Neither item waits
    for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    a weak link, the same function. Its option B changes the usage save of
    `BeforeFiles::write` at other lines. Neither item waits for the other.
- **Recommendation:** C. It is the only option that fixes both Serve and
  the Changes evidence of embedded documents, although the static build
  keeps its own reader for the files that the walk does not read. B fixes
  Serve alone without a protocol change.
- **Action:** decide after merge, because C changes the closure rule of
  `docs/protocol/mokly-public-closure.md:59-62`, and no recorded user decision
  covers that change.
