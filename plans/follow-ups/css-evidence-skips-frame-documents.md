# CSS evidence skips documents that frames load

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the fix round of finding 2 of round 1 of the
  implementation review of the branch
  `calummoore/comparison-copies-by-reference-nvrk`. That fix made the static
  embed scan count `frame[src]`, and the CSS evidence still skips it. Updated
  on 2026-12-02 after round 2 of that review: option C takes the whole load
  rule of a browser, from the split-off wider fix of the finding "The scan
  keeps unused iframe fallback copies", and the CSS evidence also skips the
  document of an `object` or an `embed` that has a `srcdoc` attribute.
- **Location:** `crates/mokly-compare/src/css_documents.rs:54` and `:57-70`,
  `crates/mokly-compare/src/comparison_resources.rs:186-211`,
  `crates/mokly-html/src/embeds.rs:9-15` (`source_attribute`),
  `crates/mokly-static/src/comparison_embeds.rs:77-106` (`collect_tree` of
  `EmbeddedDocuments`) and `:156-172` (`html_elements`),
  `crates/mokly-css/src/match_tree.rs:27`,
  `crates/mokly-compare/tests/resource_engine_tests.rs:88`, and
  `docs/protocol/mokly-css-attribution.md:5-10` and `:34-37`.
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
    loads in a nested frame: `iframe`, `frame`, `object`, or `embed`.
  - **Frameset document:** an HTML document whose body is a `<frameset>`
    element. Each of its `<frame>` elements loads a document.
  - **Static embed scan:** the scan of the before side of a static build for
    the catalogue documents that it embeds, `EmbeddedDocuments` in
    `crates/mokly-static/src/comparison_embeds.rs`.
- **Background:**
  - `docs/protocol/mokly-css-attribution.md:34-37` runs the analysis for a
    changed stylesheet that a view's composed document reaches: "a linked
    stylesheet, a transitive `@import` chain, or a stylesheet an embedded
    document links". It lists no elements. Under `:5-10`, the analysis never
    claims that a view is unchanged when a rule could apply.
  - `collect` in `crates/mokly-compare/src/css_documents.rs` walks the view's
    composed document and the documents that it embeds. At line 54 it follows
    only `iframe`, `object`, and `embed`. At `:57-70` it reads `srcdoc`, or
    else `data` for `object` and `src` for the others. It queues each
    embedded document, so it also follows deeper levels. Its trees are
    `MatchTree` values, and `MatchElement`, at
    `crates/mokly-css/src/match_tree.rs:27`, keeps the namespace of each
    element.
  - `evidence` in `crates/mokly-compare/src/comparison_resources.rs:186-211`
    matches a changed stylesheet only against the collected documents that
    link it. A changed stylesheet that no collected document links gets no
    rule record and no file-level evidence.
  - The closure walk reads `src` on every element, at
    `crates/mokly-graph/src/references.rs:180-183`. So it follows `frame[src]` in
    a public HTML file. When the frame loads a public HTML page, the
    stylesheet of that page is a changed resource of the view.
  - Since the review fixes of 2026-12-02, the static embed scan follows the
    load rule of a browser, in `collect_tree` of `EmbeddedDocuments`, at
    `crates/mokly-static/src/comparison_embeds.rs:77-106`:
    - An HTML `iframe` loads its `srcdoc` document, or else its `src`.
    - A `frame` or an `embed` loads its `src`, and an `object` loads its
      `data`. `holds_embed_markup`, in `crates/mokly-html/src/embeds.rs`,
      counts the `iframe`, `frame`, `embed`, and `object` elements and the
      `base` element. The build scans a before document that repeats its
      current page only when that function finds one of them, at
      `crates/mokly-static/src/comparison_pass_files.rs:55`, in
      `BeforeFiles::write`. That function
      and the scan share the `source_attribute` list of that file. The scan
      calls `source_attribute` at `comparison_embeds.rs:88`.
    - Only an HTML `iframe` reads `srcdoc`.
    - The scan visits only elements in the HTML namespace, and it skips the
      contents of `template` elements, through `html_elements` in the same
      file, at `:156-172`.
    - For an XML file, `mokly_html::delivered_document::read` gives each
      element its namespace and its local name, so `<h:iframe>` in the
      XHTML namespace counts as an HTML `iframe`.
  - The scan's fixture at
    `crates/mokly-static/src/_tests_/comparison/marker_support.rs:44-45` is a
    public frameset wrapper whose frame loads a catalogue page, and the build
    keeps the before snapshot of that page.
  - The CSS evidence reads `srcdoc` on each element of its list, at
    `css_documents.rs:57-64`, and then skips the `data` or `src` of that
    element. A browser reads `srcdoc` only on an `iframe`. So for an
    `object` or an `embed` with a `srcdoc` attribute, the evidence reads a
    document that no browser loads, and it skips the document that the
    browser loads.
  - The closure walk stops at a catalogue document, at
    `crates/mokly-graph/src/closure_walk.rs:75-79`. So the stylesheet of a
    catalogue page that a frame loads is not a resource of the view, and
    the CSS evidence does not see it, with or without a fix here. Only a
    frame that loads a public HTML page can show these problems.
  - `mokly-html` parses with html5ever 0.39.0. html5ever keeps a `frame`
    element only in a frameset document: its "in body" mode drops a `<frame>`
    start tag, at `html5ever-0.39.0/src/tree_builder/rules.rs:982`, and its
    "in frameset" mode inserts it, at `:1523`. So the `frame` case needs a
    frameset document, such as a public wrapper that an `iframe` of a view
    loads, or a `srcdoc` that holds a frameset.
  - `an_embedded_stylesheet_matches_its_own_document_and_cannot_match_the_host`,
    at `crates/mokly-compare/tests/resource_engine_tests.rs:88`, tests a
    stylesheet that the document of an `iframe` links. No test covers a
    `frame`, or an `object` or an `embed` with a `srcdoc` attribute.
  - `mokly-compare` and `mokly-static` both depend on `mokly-html` and
    `mokly-graph`, in their `Cargo.toml` files. `mokly-html` depends on
    neither of them.
- **Problem:** When a view embeds a frameset document, the CSS evidence skips
  the public HTML pages that its `frame` elements load. It also skips the
  page that an `object` or an `embed` with a `srcdoc` attribute loads. A
  changed rule of a stylesheet that only such a page links leaves no
  evidence on the view, so the view can read Unmodified, against
  `docs/protocol/mokly-css-attribution.md:5-10`.
- **Screenshot:** None, because no run has built such a view with a changed
  stylesheet yet.
- **Impact if no action:** Changes can hide a visible style change of such a
  view, so the reviewer does not see it.
- **Root question:** How does the CSS evidence read every document that a
  view loads in a frame, as a browser loads it?
- **Options:**
  - **A.** Change nothing. Frameset documents and `srcdoc` on an `object` or
    an `embed` are rare, and a style change of their frames stays out of
    Changes. Effort: Small.
  - **B.** Add `frame` to the list at `css_documents.rs:54`, and read
    `srcdoc` only on an `iframe`, at `:57`. The code at `:66-70` already
    gives `frame` its `src`. Add a regression case beside
    `an_embedded_stylesheet_matches_its_own_document_and_cannot_match_the_host`:
    the view's `iframe` loads a public frameset wrapper, whose `frame` loads
    a public HTML page that links the stylesheet. An edit of a rule that
    matches that page keeps the view in Changes. Add a second case with an
    `object` that has a `srcdoc` attribute and a `data` page. Do not reuse
    the static fixture, whose frame loads a catalogue page. The static embed
    scan keeps its own rule. Effort: Small.
  - **C.** Build on `source_attribute` in `mokly-html` with a shared
    function that gives the document that a browser loads in a nested
    frame. It takes the namespace, the local name, and the attributes, so
    both tree types can call it:
    - For an HTML `iframe`, its `srcdoc` document, or else its `src`.
    - For a `frame` or an `embed`, its `src`, and for an `object`, its
      `data`.
    - Nothing for another element, or for an element outside the HTML
      namespace.
    - `collect_tree` of the static embed scan and `collect` of
      `css_documents.rs` call it in place of their own rules. Each walk
      skips `template` contents, as `html_elements` of the static scan does.
    - Both crates already depend on `mokly-html`, and `mokly-html` depends on
      neither, so C adds no dependency and no cycle.
    - The CSS evidence then adds the `frame` pages and the `data` or `src`
      pages of an `object` or an `embed` with a `srcdoc` attribute. It drops
      only documents that no browser loads, so it meets
      `docs/protocol/mokly-css-attribution.md:5-10`.
    - Use the regression cases of B, and keep the scan cases of
      `crates/mokly-static`. Effort: Medium, because it reaches
      `mokly-html` and `mokly-compare`, with the tests of each.
- **Left out:**
  - Follow every `src` and `data` reference to an HTML file, as the closure
    walk does. Only `iframe`, `frame`, `object`, and `embed` load an embedded
    document. Evidence from other elements keeps views that no changed rule
    can reach, against the narrowing purpose of
    `docs/protocol/mokly-css-attribution.md:5-10`.
  - Read the closure's list of embedded documents, which is option C of
    [embedded-document-closures.md](./embedded-document-closures.md). For
    this problem, C here is better on every point: it gives the same result
    for frames and needs no user decision.
  - A test that compares the rules of the two readers. C leaves one rule, so
    there is nothing to compare.
- **Wider fix:** C. Every reader of embedded documents then uses one rule, so
  no reader can leave out an element or read an attribute that no browser
  loads again.
- **Previous examples:** The static embed scan left out `frame[src]` until
  the review fix of 2026-12-02 on the branch
  `calummoore/comparison-copies-by-reference-nvrk`. Until a later fix of the
  same day, it also kept the `src` page of an `iframe` with a `srcdoc`
  attribute, and it read `srcdoc` on `frame`, `object`, and `embed`.
  [embedded-document-closures.md](./embedded-document-closures.md) names
  `css_documents.rs` as a reader of embedded documents beside the closure.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: it moves `comparison_resources::evidence` off the consumer. Whichever lands second carries the change of the other.
  - `plans/follow-ups/srcdoc-frames-pair-by-element-number.md`: it changes the frame naming in the same loop of `css_documents::collect`. Whichever lands second must keep the other's change.
  - [css-documents-reference-table.md](./css-documents-reference-table.md):
    its option A uses `reference_positions::kind` to restrict `srcdoc` to
    iframes. The user chose the shared reference table for the closure and
    Changes on 2026-11-25. The [resource contract](../../docs/protocol/mokly-comparison.md#resources)
    states that rule. Options B and C here cover the same `srcdoc` case
    and also cover `frame[src]`.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C records the embedding edges of the closure "by element kind",
    and it can use the function of C here. The items stay apart, because
    neither problem covers the other. That item is about the catalogue
    documents that the closure skips. This item is about the public frame
    documents that the closure walks and the CSS evidence skips. Neither
    item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): it
    names the static embed scan, `EmbeddedDocuments` in
    `crates/mokly-static/src/comparison_embeds.rs:14`, which every option
    there keeps. C here extends the shared element list that the scan uses
    into a rule for the active source. Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the same
    function, `collect` of `css_documents.rs`. That item changes its
    lowercase HTML test at line 77 and its UTF-8 decoding at line 83, and
    this item changes its element rule at lines 54-70. Both can use
    `mokly-html`. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): both
    items change `collect_tree` of `EmbeddedDocuments`, at
    `crates/mokly-static/src/comparison_embeds.rs:77-106`, and build on the
    element list in `crates/mokly-html/src/embeds.rs`. Its option B resolves
    the base at the first embed element, and `holds_embed_markup` then
    counts the elements of that list only. Neither item waits for the other.
  - [comparison-reads-bypass-side-permits.md](./comparison-reads-bypass-side-permits.md):
    the same function, `collect`. Its option D scans the generated documents
    that a view embeds inside the slot reads of the view pass, and that scan
    must follow the element rule that this item changes. Neither item waits
    for the other.
  - [css-analysis-span-covers-whole-view.md](./css-analysis-span-covers-whole-view.md):
    the same `evidence` call. This item changes the documents that it pairs,
    and so the stylesheet and document pairs that options B and D of that
    item count. Neither item waits for the other.
- **Recommendation:** C. It leaves one rule for both readers, so the CSS
  evidence and the static embed scan cannot disagree on an element again. B
  fixes the evidence alone at a smaller cost.
- **Action:** fix after merge, apply C, because the problem is in
  `crates/mokly-compare/src/css_documents.rs`, which the branch that found
  it does not change, and the fix reaches that file. The branch changes the
  other files of C, `crates/mokly-html` and
  `crates/mokly-static/src/comparison_embeds.rs`.
