# Mixed-case public HTML and CSS skip the closure

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: new problems of
  the checks of findings 2 and 51, outside the scope of the branch.
- **Location:** `crates/mokly-graph/src/closure_target.rs:69`,
  `crates/mokly-graph/src/resource_edges.rs:11` and `:27`,
  `crates/mokly-graph/src/closure_prefetch.rs:33`,
  `crates/mokly-graph/src/planning_resources.rs:60-62`,
  `crates/mokly-compare/src/css_documents.rs:74`,
  `crates/mokly-compare/src/comparison_resources.rs:179` and `:205-229`,
  `crates/mokly-compare/src/resource_memo.rs:101` and `:159`,
  `crates/mokly-compare/src/resource_comparison.rs:24` and `:69`,
  `crates/mokly-server/src/assets.rs:139`,
  `crates/mkc-publications/src/reservation/reserve.rs:204`, and
  `docs/protocol/mokly-public-closure.md:59`.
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
  - Serve, at `crates/mokly-server/src/assets.rs:139`, and Mokly Cloud, at
    `crates/mkc-publications/src/reservation/reserve.rs:204`, choose the
    content type of a public file with `mime_guess` 2.0.5. Its lookup ignores
    case. It types `.html`, `.htm`, `.shtml`, and `.hxt` as `text/html`, and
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
    `crates/mokly-compare/src/css_documents.rs:74`.
  - The CSS evidence reads the rules of a changed stylesheet only when its
    name ends in lowercase `.css`:
    - `crates/mokly-compare/src/comparison_resources.rs:179` sends only those
      names to the rule diff.
    - `crates/mokly-compare/src/resource_memo.rs:101` reads every other file
      as an opaque file, and `:159` reads `url()` and `@import` references
      only from those names.
    - `crates/mokly-compare/src/resource_comparison.rs:24` and `:69` compare
      every other file by its digest.
  - So a changed `.CSS` file goes to the file evidence of
    `crates/mokly-compare/src/comparison_resources.rs:205-229`. It keeps each
    view that reaches it in Changes, also when no changed rule can apply.
  - `docs/protocol/mokly-public-closure.md:59` says that "authored HTML and
    CSS are walked transitively". It does not say which file names are HTML
    or CSS. Under `:118-122`, Serve answers 404 for a file outside the
    closure. Under `:127-129`, `build` copies exactly the closure, with
    exact paths and bytes.
  - The static build has its own scan of embedded documents for the before
    side of a comparison. On 2026-12-02 the branch replaced its lowercase
    test with a scan of every copied public file except the types that a
    browser never renders as a document, in `public_file_may_embed_documents`
    of `crates/mokly-static/src/comparison_files.rs`. Before that fix, an
    equal catalogue page that only a public `bridge.HTML` embedded lost its
    before snapshot. The closure walk and the CSS evidence kept their
    lowercase tests.
- **Problem:** A public `.HTML`, `.shtml`, or `.xhtml` file, or a `.CSS`
  stylesheet, gets no reference check and no copies of the files that only
  it loads. An embedded `.HTML` document gets no CSS evidence, and a changed
  `.CSS` stylesheet gets file evidence in place of a rule diff. Serve and
  Mokly Cloud still serve each one as an HTML document or a stylesheet.
- **Screenshot:** None, because no run has built a catalogue with a
  mixed-case public HTML or CSS file yet.
- **Impact if no action:** The images, stylesheets, and public pages that
  only such a file loads are missing in the static output, in Mokly Cloud,
  and in Serve, and the build reports no error. Changes can miss a style
  change inside such an embedded document, and it keeps every view that
  reaches a changed `.CSS` file. The author's workaround is a lowercase
  `.html`, `.htm`, or `.css` name.
- **Root question:** How does Mokly walk and check every public file that a
  host serves as an HTML document or a stylesheet?
- **Options:**
  - **A.** Change nothing. These files keep no reference check, no closure
    copies, and no CSS evidence. Effort: Small.
  - **B.** Match `.html`, `.htm`, and `.css` without regard to case at each
    place above: the closure walk, the planning, the CSS evidence of
    embedded documents, and the rule diff of `comparison_resources.rs`,
    `resource_memo.rs`, and `resource_comparison.rs`. A broken reference in
    such a file then fails the build, which is new validation. `.shtml`,
    `.hxt`, `.xhtml`, and `.xht` files stay unwalked. Effort: Small.
  - **C.** Add one case-insensitive test of the file kind, "a file that
    Mokly reads as HTML or CSS", with its own list of extensions, in a shared
    crate such as `mokly-model`. The closure walk, the planning, the CSS
    evidence of embedded documents, and the rule diff call it. The static
    scan keeps its wider rule, which also reads files of unknown type. The
    servers keep their own `mime_guess` table, so the two lists can drift
    apart again. A broken reference in a mixed-case HTML file then fails the
    build, which is new validation. Effort: Medium.
  - **D.** Add one function on the `mime_guess` table, in a Mokly crate such
    as `mokly-model`, that names the kind of a public file: HTML document,
    stylesheet, or other. The closure walk, the planning, the CSS evidence
    of embedded documents, the rule diff, Serve's `content_type`, and Mokly
    Cloud's reservation call it. The walk then follows the table by which
    the servers deliver each file. `mkc-publications` then depends on a
    `mokly-*` crate, which the repository allows. The change of the files
    that Mokly walks is new validation, and the closure rule of
    `docs/protocol/mokly-public-closure.md` changes. Effort: Medium.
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
- **Wider fix:** D. The walkers and the servers then read one table, so they
  cannot disagree again on which files are HTML or CSS.
- **Previous examples:** The static build's own scan of embedded documents
  had the same lowercase test until the branch
  `calummoore/comparison-copies-by-reference-nvrk` replaced it on 2026-12-02.
  [generated-asset-media-types.md](./generated-asset-media-types.md) records
  another place where the type of Serve's `mime_guess` and a Mokly table
  disagree.
- **Related:**
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C reads embedded documents from the closure, so it waits for this
    fix.
  - [generated-asset-media-types.md](./generated-asset-media-types.md): the
    same `content_type` of `crates/mokly-server/src/assets.rs`. D here moves
    the lookup of authored files to a shared function. B there gives
    generated assets the types of the compiler's extension table. Neither
    item waits for the other, because they change different lookups.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    the same function, `collect` of `crates/mokly-compare/src/css_documents.rs`.
    That item changes its element list at line 51, and this item changes its
    lowercase HTML test at line 74. Neither item waits for the other.
  - [style-memo-for-every-scan.md](./style-memo-for-every-scan.md): the same
    function, `urls` of `crates/mokly-graph/src/resource_edges.rs`. That
    item memoizes its parse, and every option here except A changes which
    files it parses. Neither item waits for the other.
  - Other parts of the same files, with no shared cause or fix. Neither item
    of each pair waits for the other:
    - [plain-text-link-identity.md](./plain-text-link-identity.md) and
      [head-graph-preparation-cost.md](./head-graph-preparation-cost.md), in
      `crates/mokly-graph/src/planning_resources.rs`.
    - [dev-preparation-partial-build.md](./dev-preparation-partial-build.md),
      in `crates/mokly-server/src/assets.rs`.
    - [plan-reservation-round-trips.md](./plan-reservation-round-trips.md),
      in `crates/mkc-publications/src/reservation/reserve.rs`.
- **Recommendation:** D. It makes the walk and the rule diff follow the table
  by which Serve and Mokly Cloud deliver each file, so every name that they
  serve as HTML or CSS gets the checks of its lowercase form, at the effort
  of C. B leaves `.shtml` and `.xhtml` files unwalked.
- **Action:** ask the user, because every option that walks these files
  makes a broken reference in them fail the build, which is new validation
  that only the user can add.
