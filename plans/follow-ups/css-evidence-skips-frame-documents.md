# CSS evidence skips documents that frames load

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the fix round of finding 2 of round 1 of the
  implementation review of the branch
  `calummoore/comparison-copies-by-reference-nvrk`. That fix made the static
  embed scan count `frame[src]`, and the CSS evidence still skips it.
- **Location:** `crates/mokly-compare/src/css_documents.rs:51` and `:54-67`,
  `crates/mokly-compare/src/comparison_resources.rs:179-204`,
  `crates/mokly-html/src/embeds.rs:8-14`,
  `crates/mokly-static/src/comparison_embeds.rs:67`,
  `crates/mokly-compare/tests/resource_engine_tests.rs:88`, and
  `docs/protocol/mokly-css-attribution.md:34-37`.
- **Reason:** The branch that found the problem did not change
  `crates/mokly-compare/src/css_documents.rs`, and the same list is on
  `origin/main` at `41d89192c`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **CSS evidence:** the per-view record of the changed stylesheet rules that
    a view's documents can match, under `docs/protocol/mokly-css-attribution.md`.
    Changes keeps a view when a changed rule could apply to one of its
    documents.
  - **Embedded document:** a document that an element of another document
    loads: `iframe`, `frame`, `object`, or `embed`.
  - **Frameset document:** an HTML document whose body is a `<frameset>`
    element. Each of its `<frame>` elements loads a document.
  - **Static embed scan:** the scan of the before side of a static build for
    the catalogue documents that it embeds, in
    `crates/mokly-static/src/comparison_embeds.rs`.
- **Background:**
  - `docs/protocol/mokly-css-attribution.md:34-37` runs the analysis for a
    changed stylesheet that a view's composed document reaches: "a linked
    stylesheet, a transitive `@import` chain, or a stylesheet an embedded
    document links". It lists no elements. Under `:5-10`, the analysis never
    claims that a view is unchanged when a rule could apply.
  - `collect` in `crates/mokly-compare/src/css_documents.rs` walks the view's
    composed document and the documents that it embeds. At line 51 it follows
    only `iframe`, `object`, and `embed`. At `:54-67` it reads `srcdoc`, or
    else `data` for `object` and `src` for the others. It queues each
    embedded document, so it also follows deeper levels.
  - `evidence` in `crates/mokly-compare/src/comparison_resources.rs:179-204`
    matches a changed stylesheet only against the collected documents that
    link it. A changed stylesheet that no collected document links gets no
    rule record and no file-level evidence.
  - The closure walk reads `src` on every element, at
    `crates/mokly-graph/src/references.rs:183`. So it follows `frame[src]` in
    a public HTML file. When the frame loads a public HTML page, the
    stylesheet of that page is a changed resource of the view.
  - The static embed scan counts `frame[src]` since the review fix of
    2026-12-02. Since commit `916e7997d`, it reads its elements from
    `source_attribute` in `crates/mokly-html/src/embeds.rs:8-14`, at
    `crates/mokly-static/src/comparison_embeds.rs:67`. Its
    fixture at `crates/mokly-static/src/_tests_/comparison/marker_support.rs:38-39`
    is a public frameset wrapper whose frame loads a catalogue page, and the
    build keeps the before snapshot of that page.
  - The closure walk stops at a catalogue document, at
    `crates/mokly-graph/src/closure_walk.rs:75-79`. So the stylesheet of a
    catalogue page that a frame loads is not a resource of the view, and
    the CSS evidence does not see it, with or without a fix here. Only a
    frame that loads a public HTML page can show this problem.
  - `mokly-html` parses with html5ever 0.39.0. html5ever keeps a `frame`
    element only in a frameset document: its "in body" mode drops a `<frame>`
    start tag, at `html5ever-0.39.0/src/tree_builder/rules.rs:982`, and its
    "in frameset" mode inserts it, at `:1523`. So the case needs a frameset
    document, such as a public wrapper that an `iframe` of a view loads, or a
    `srcdoc` that holds a frameset.
  - Both readers also read `srcdoc` on each element of their lists. A browser
    reads `srcdoc` only on `iframe`. Reading it on other elements only adds
    documents, so the analysis stays sound.
  - `an_embedded_stylesheet_matches_its_own_document_and_cannot_match_the_host`,
    at `crates/mokly-compare/tests/resource_engine_tests.rs:88`, tests a
    stylesheet that the document of an `iframe` links. No test covers a
    `frame`.
  - `mokly-compare` and `mokly-static` both depend on `mokly-html` and
    `mokly-graph`, in their `Cargo.toml` files. `mokly-html` depends on
    neither of them.
- **Problem:** When a view embeds a frameset document, the CSS evidence skips
  the public HTML pages that its `frame` elements load. A changed rule of a
  stylesheet that only such a page links leaves no evidence on the view.
  So the view can read Unmodified, against
  `docs/protocol/mokly-css-attribution.md:5-10`.
- **Screenshot:** None, because no run has built a view whose frameset
  wrapper loads a page with a changed stylesheet yet.
- **Impact if no action:** Changes can hide a visible style change of such a
  view, so the reviewer does not see it.
- **Root question:** How does the CSS evidence read every document that a
  view loads in a frame, whatever element loads it?
- **Options:**
  - **A.** Change nothing. Frameset documents are rare, and a style change of
    their frames stays out of Changes. Effort: Small.
  - **B.** Add `frame` to the list at `css_documents.rs:51`. The code at
    `:63-67` already gives it `src`. Add a regression case beside
    `an_embedded_stylesheet_matches_its_own_document_and_cannot_match_the_host`:
    the view's `iframe` loads a public frameset wrapper, whose `frame` loads
    a public HTML page that links the stylesheet. An edit of a rule that
    matches that page keeps the view in Changes. Do not reuse the static
    fixture, whose frame loads a catalogue page. The CSS evidence keeps its
    own list beside the shared list of the static embed scan. Effort: Small.
  - **C.** Let `css_documents.rs` call `source_attribute` in
    `crates/mokly-html/src/embeds.rs` in place of its own list. That function
    gives the URL attribute of each element that loads an embedded document:
    `src` for `iframe`, `frame`, and `embed`, and `data` for `object`. Commit
    `916e7997d` added it, and `comparison_embeds.rs` already calls it.
    `mokly-compare` already depends on `mokly-html`, and `mokly-html` depends
    on neither crate, so C adds no dependency and no cycle. Use the
    regression case of B. Effort: Small.
- **Left out:**
  - Follow every `src` and `data` reference to an HTML file, as the closure
    walk does. Only `iframe`, `frame`, `object`, and `embed` load an embedded
    document. Evidence from other elements keeps views that no changed rule
    can reach, against the narrowing purpose of
    `docs/protocol/mokly-css-attribution.md:5-10`.
  - Read the closure's list of embedded documents, which is option C of
    [embedded-document-closures.md](./embedded-document-closures.md). For
    this problem, C here is better on every point: it gives the same result
    for frames at Small effort and needs no user decision.
  - A test that compares the two lists. C leaves one list, so there is
    nothing to compare.
- **Wider fix:** C. Every reader of embedded documents then uses one list, so
  no reader can leave out an element again.
- **Previous examples:** The static embed scan also left out `frame[src]`
  until the review fix of 2026-12-02 on the branch
  `calummoore/comparison-copies-by-reference-nvrk`.
  [embedded-document-closures.md](./embedded-document-closures.md) names
  `css_documents.rs` as a reader of embedded documents beside the closure.
- **Related:**
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C records the embedding edges of the closure "by element kind",
    and it can use the shared element list that C here uses. The items stay
    apart, because
    neither problem covers the other. That item is about the catalogue
    documents that the closure skips. This item is about the public frame
    documents that the closure walks and the CSS evidence skips. Neither
    item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): it
    names the static embed scan, `EmbeddedDocuments` in
    `crates/mokly-static/src/comparison_embeds.rs:13`, which every option
    there keeps. Since commit `916e7997d`, that scan reads the shared element
    list that C here gives the CSS evidence. Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the same
    function, `collect` of `css_documents.rs`. That item changes its
    lowercase HTML test at line 74, and this item changes its element list
    at line 51. Neither item waits for the other.
- **Recommendation:** C. It costs the same as B, and it leaves one list for
  both readers, so the CSS evidence and the static embed scan cannot
  disagree on `frame` again.
- **Action:** fix after merge, apply C, because the branch that found the
  problem did not change `crates/mokly-compare/src/css_documents.rs`, and
  the fix reaches `crates/mokly-compare`, outside its diff.
