# Mixed-case or UTF-16 public HTML skips the closure

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: new problems of
  the checks of findings 2 and 51, outside the scope of the branch. Updated
  on 2026-12-02 after round 2 of that review: two new problems of the checks
  of findings 55 and 82, the address forms that the walk rejects and the
  UTF-16 public HTML that it decodes as UTF-8.
- **Location:** `crates/mokly-graph/src/closure_target.rs:69`,
  `crates/mokly-graph/src/resource_edges.rs:11` and `:27-30`,
  `crates/mokly-graph/src/closure_walk.rs:48-59`,
  `crates/mokly-graph/src/closure_prefetch.rs:33`,
  `crates/mokly-graph/src/planning_resources.rs:60-62`,
  `crates/mokly-compare/src/css_documents.rs:77` and `:83`,
  `crates/mokly-compare/src/comparison_resources.rs:186` and `:212-236`,
  `crates/mokly-compare/src/resource_memo.rs:101` and `:159`,
  `crates/mokly-compare/src/resource_comparison.rs:24` and `:69`,
  `crates/mokly-server/src/public_read.rs:63-67`,
  `crates/mkc-publications/src/reservation/reserve.rs:213`,
  `crates/mokly-content-types/src/lib.rs:67-78`, and
  `docs/protocol/mokly-public-closure.md:56-62`.
- **Reason:** The same lines are on `origin/main` at `41d89192c`, so the
  review of the branch put the problem outside its scope, and each fix adds
  validation that the user must choose.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Public file:** an authored file of the repository that a catalogue
    document references. The output copies it under `static/` at its
    repository-relative path.
  - **Closure:** the set of public files that one document loads. The graph
    walks it from the document's HTML and CSS. `build` copies exactly the
    closure, and Serve answers only the files in it.
  - **CSS evidence:** the per-view record of the changed stylesheet rules
    that a view's documents can match. Changes keeps a view when a changed
    rule could apply to it. `crates/mokly-compare/src/css_documents.rs` also
    reads the stylesheets of the documents that a view embeds.
  - **File evidence:** the record of a changed file that the analysis does
    not read as a stylesheet. It keeps each view that reaches the file in
    Changes, without a rule diff.
  - **`mime_guess`:** the Rust crate, version 2.0.5, that Serve and Mokly
    Cloud use to choose the content type of a public file from its
    extension.
- **Background:**
  - Serve and Mokly Cloud use `delivered_content_type` at the paths above.
    It checks the generated asset table before the `mime_guess` fallback.
    The fallback ignores case. It types `.html`, `.htm`, `.shtml`, and `.hxt`
    as `text/html`, and
    `.xhtml` and `.xht` as `application/xhtml+xml`. So both serve
    `wrapper.HTM` as HTML and `theme.CSS` as `text/css`.
  - The closure walk reads the references of a public file only when its
    name ends in lowercase `.css`, `.html`, or `.htm`:
    - `crates/mokly-graph/src/closure_target.rs:69` treats every other file
      as an opaque file with no child links.
    - `crates/mokly-graph/src/resource_edges.rs:11` and `:27` parse only
      those names.
    - `crates/mokly-graph/src/closure_prefetch.rs:33` prefetches only those
      names.
    - The planning of declared resources reads edges only from those names,
      at `crates/mokly-graph/src/planning_resources.rs:60-62`.
  - The CSS evidence reads an embedded document only when its name ends in
    lowercase `.html` or `.htm`, at
    `crates/mokly-compare/src/css_documents.rs:77`.
  - The CSS evidence reads the rules of a changed stylesheet only when its
    name ends in lowercase `.css`:
    - `crates/mokly-compare/src/comparison_resources.rs:186` sends only those
      names to the rule diff.
    - `crates/mokly-compare/src/resource_memo.rs:101` reads every other file
      as an opaque file, and `:159` reads `url()` and `@import` references
      only from those names.
    - `crates/mokly-compare/src/resource_comparison.rs:24` and `:69` compare
      every other file by its digest.
  - So a changed `.CSS` file goes to the file evidence of
    `crates/mokly-compare/src/comparison_resources.rs:212-236`. It keeps each
    view that reaches it in Changes, also when no changed rule can apply.
  - `docs/protocol/mokly-public-closure.md:56-58` says that "authored HTML and
    CSS are walked transitively". It does not say which file names are HTML
    or CSS. Under `:116-121`, Serve answers 404 for a file outside the
    closure. Under `:125-127`, `build` copies exactly the closure, with
    exact paths and bytes.
  - The static build has its own scan of embedded documents for the before
    side of a comparison, `EmbeddedDocuments` in
    `crates/mokly-static/src/comparison_embeds.rs`. On 2026-12-02 the branch
    replaced its lowercase test. Before that fix, an equal catalogue page
    that only a public `bridge.HTML` embedded lost its before snapshot. The
    closure walk and the CSS evidence kept their lowercase tests.
  - Since a later fix of the same day, the scan reads each copied public
    file through `mokly_html::delivered_document::read`, in
    `crates/mokly-html/src/delivered_document.rs`. The reader chooses by the
    same asset table and `mime_guess` fallback as Serve and Mokly Cloud. It parses HTML types
    and files of unknown type as HTML, and XML types, `text/xml`,
    `application/xml`, and every `+xml` type, as HTML and also as XML. It
    skips every other known type, because no browser renders it as markup.
    It decodes a UTF-8 or UTF-16 byte-order mark.
  - The scan also resolves an address as a browser and a static host do. It
    trims leading and trailing spaces and control characters, removes tabs
    and newlines inside the address, reads a backslash as a slash, and reads
    a directory address, such as `topic/`, as its `index.html`. When it
    cannot resolve a local address, the build keeps every before snapshot.
  - The closure walk and the CSS evidence decode a public `.html` or `.htm`
    file as UTF-8, at `crates/mokly-graph/src/resource_edges.rs:27-30` and
    `crates/mokly-compare/src/css_documents.rs:83`. A browser decodes a file
    that starts with a UTF-16 byte-order mark as UTF-16, before it reads any
    other encoding source. Read as UTF-8, UTF-16 text has a NUL byte after
    each `<`, so the parser opens no tag and finds no reference.
  - The closure walk fails the build on a reference that it cannot resolve,
    at `crates/mokly-graph/src/closure_walk.rs:48-59`. It rejects leading or
    trailing whitespace, at `crates/mokly-graph/src/urls.rs:76`, and an
    empty path segment, as in the directory address `topic/`, at
    `crates/mokly-model/src/routes.rs:66`. A browser trims the whitespace,
    and a static host serves the `index.html` of a directory address, under
    `docs/protocol/mokly-export-delivery.md:8-9`. The walk does not read a
    `bridge.HTML` or `.shtml` wrapper today, so such a wrapper with these
    addresses works on every host and passes the build.
- **Problem:** A public `.HTML`, `.shtml`, or `.xhtml` file, or a `.CSS`
  stylesheet, gets no reference check and no copies of the files that only
  it loads. A public `.html` file in UTF-16 with a byte-order mark gets the
  same gaps, and an embedded `.HTML` or UTF-16 document gets no CSS
  evidence. A changed `.CSS` stylesheet gets file evidence in place of a
  rule diff, although Serve and Mokly Cloud serve each file as an HTML
  document or a stylesheet.
- **Screenshot:** None, because no run has built a catalogue with a
  mixed-case or UTF-16 public HTML file, or a mixed-case CSS file, yet.
- **Impact if no action:** The images, stylesheets, and public pages that
  only such a file loads are missing in the static output, in Mokly Cloud,
  and in Serve, and the build reports no error. Changes can miss a style
  change inside such an embedded document, and it keeps every view that
  reaches a changed `.CSS` file. The author's workaround is a lowercase
  `.html`, `.htm`, or `.css` name and UTF-8 text.
- **Root question:** How does Mokly walk and check every public file that a
  host serves as an HTML document or a stylesheet, as a browser reads it?
- **Options:**
  - **A.** Change nothing. These files keep no reference check, no closure
    copies, and no CSS evidence. Effort: Small.
  - **B.** Match `.html`, `.htm`, and `.css` without regard to case at each
    place above: the closure walk, the planning, the CSS evidence of
    embedded documents, and the rule diff of `comparison_resources.rs`,
    `resource_memo.rs`, and `resource_comparison.rs`. A broken reference in
    such a file then fails the build, which is new validation. So does a
    directory address or an address with leading or trailing whitespace in
    such a file, although every host serves it. `.shtml`, `.hxt`, `.xhtml`,
    and `.xht` files stay unwalked, and UTF-16 files stay misread. Effort:
    Small.
  - **C.** Add one case-insensitive test of the file kind, "a file that
    Mokly reads as HTML or CSS", with its own list of extensions, in a shared
    crate such as `mokly-model`. The closure walk, the planning, the CSS
    evidence of embedded documents, and the rule diff call it. The static
    scan keeps its wider rule, which also reads files of unknown type. The
    servers still use the delivery lookup, so the two lists can drift apart. A broken reference in a mixed-case HTML file then fails the
    build, which is new validation. So does a directory or padded address in
    such a file, as in B. UTF-16 files stay misread. Effort: Medium.
  - **D.** Add a shared file-kind lookup for HTML documents, stylesheets,
    and other files, based on the same media types as `delivered_content_type`.
    The closure walk, the planning, the CSS evidence of embedded documents,
    and the rule diff use it. Serve and Mokly Cloud already share the type
    lookup through `mokly-content-types`. The change of the files that Mokly
    walks is new validation, and the closure rule of
    `docs/protocol/mokly-public-closure.md` changes. A directory or padded
    address in a newly walked file fails the build, as in B. UTF-16 files
    stay misread. Effort: Medium.
  - **E.** Do D. Also let the closure walk and the CSS evidence read each
    HTML file through `mokly_html::delivered_document::read`, which the
    static scan uses since 2026-12-02: it decodes a byte-order mark and
    parses each XML media type as XML. They then read a UTF-16 file as a
    browser does, and a walk of `.xhtml` files gets the XML parse. Let the
    walk resolve a directory or padded address in a public file as the
    static scan does, so that an address that every host serves does not
    fail the build. A broken reference in a UTF-16 file then fails the build
    too, which is new validation, and the URL rule of the closure changes
    for public files. Effort: Large, because E does all of D, which is
    Medium, and also changes the reader of the closure walk in `mokly-graph`
    and of the CSS evidence in `mokly-compare`, and the URL rule of the
    closure, with the tests of each.
- **Left out:**
  - Walk every public file as HTML. It parses images and fonts as HTML, and
    a stray reference in a text file can fail the build.
  - Reject a public HTML or CSS file whose extension is not lowercase. It
    breaks inputs that Serve and Mokly Cloud serve now, and it is a new build
    error.
  - Test the bytes, such as a leading `<html>`. The browser chooses by the
    served type, not by the bytes.
  - Copy such a file under a lowercase name. `build` copies the closure with
    exact paths and bytes, and the referencing document names the original
    path.
  - One shared record of embedded documents for the static build, Serve, and
    the CSS evidence, which is option C of
    [embedded-document-closures.md](./embedded-document-closures.md). It
    reads embedded documents from the closure, so it needs this fix first.
- **Wider fix:** E. The walkers and the servers then read one table, and the
  readers of public HTML share one decoder and parser, so they cannot
  disagree again on which files are HTML or CSS, or on how a browser reads
  them.
- **Previous examples:** The static build's own scan of embedded documents
  had the same lowercase test until the branch
  `calummoore/comparison-copies-by-reference-nvrk` replaced it on 2026-12-02.
  The same scan decoded every file as UTF-8 until later that day.
  [generated-asset-media-types.md](./generated-asset-media-types.md) records
  an earlier mismatch between Serve's MIME lookup and the generated asset
  table. The shared delivery lookup fixed that mismatch on 2026-11-25.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: it moves `comparison_resources::evidence` off the consumer. Whichever lands second carries the change of the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C reads embedded documents from the closure, so it waits for this
    fix, and it needs the address rules of E here.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md):
    its option C moves the whole read of each public file that the embed
    scan reads into the closure walk, so that option waits for this fix.
  - [generated-asset-media-types.md](./generated-asset-media-types.md): both
    touch delivered media types. D here applies the authored-file lookup to
    the closure walk. B there gives generated assets a closed type. Neither
    item waits for the other, because they change different lookups.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    the same function, `collect` of `crates/mokly-compare/src/css_documents.rs`.
    That item replaces its element rule, at lines 54-70, with one function of
    `crates/mokly-html`. This item changes its lowercase HTML test at line
    77, and E here its UTF-8 decoding at line 83. Both can use the same
    `mokly-html` reader. Neither item waits for the other.
  - [style-memo-for-every-scan.md](./style-memo-for-every-scan.md): the same
    function, `urls` of `crates/mokly-graph/src/resource_edges.rs`. That
    item memoizes its parse, and every option here except A changes which
    files it parses. Neither item waits for the other.
  - [comparison-reads-bypass-side-permits.md](./comparison-reads-bypass-side-permits.md):
    the same function, `collect` of `crates/mokly-compare/src/css_documents.rs`.
    Its option D scans the generated documents that a view embeds inside the
    slot reads of the view pass, and that scan must follow the file-kind test
    at line 77 that this item changes. Neither item waits for the other.
  - [css-analysis-span-covers-whole-view.md](./css-analysis-span-covers-whole-view.md):
    the same `evidence` call of `crates/mokly-compare/src/comparison_resources.rs`.
    This item changes the resources that it reads, and so the stylesheet and
    document pairs that options B and D of that item count. Neither item
    waits for the other.
  - Other parts of the same files, with no shared cause or fix. Neither item
    of each pair waits for the other:
    - [plain-text-link-identity.md](./plain-text-link-identity.md) and
      [head-graph-preparation-cost.md](./head-graph-preparation-cost.md), in
      `crates/mokly-graph/src/planning_resources.rs`.
    - [dev-preparation-partial-build.md](./dev-preparation-partial-build.md),
      in `crates/mokly-server/src/assets.rs`.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    option C joins the embed scan with the closure walk that this item
    changes. Until this item lands, that walk reads only lowercase `.html`
    and `.htm` files as HTML and decodes UTF-16 HTML as UTF-8, so C keeps
    the scan for those files. Neither item waits for the other.
  - [dot-route-loses-extension.md](./dot-route-loses-extension.md): the same
    code and the same class. It names the same suffix checks in
    `resource_edges.rs`, `resource_memo.rs` and `comparison_resources.rs`,
    and the content type at `reserve.rs:213`. In both items a name rule
    decides how Mokly reads or types a file. Neither item waits for the
    other.
- **Recommendation:** E. It makes the walk and the rule diff follow the table
  by which Serve and Mokly Cloud deliver each file, and read each file as a
  browser does, so every file that they serve as HTML or CSS gets the checks
  of a lowercase UTF-8 file, and no address that a host serves fails the
  build. B, C, and D cost less, but they misread UTF-16 files and fail the
  build on directory and padded addresses that hosts serve, and B also
  leaves `.shtml` and `.xhtml` files unwalked.
- **Action:** ask the user, because every option that walks these files
  makes a broken reference in them fail the build, which is new validation
  that only the user can add.
