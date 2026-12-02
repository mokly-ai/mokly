# Closures skip catalogue documents that a pane embeds

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Large (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from round 2 of the review of branch
  `calummoore/startup-performance-optimization`: an outside-scope note,
  finding 3, and a new problem of its check. Updated on 2026-12-02, when the
  branch `calummoore/comparison-copies-by-reference-nvrk` gave the static
  build its own scan of embedded documents. Updated again on 2026-12-02 after
  the review of that branch: the scan reads copied public files of any name
  and counts `frame[src]`, and option C names the lowercase HTML test of the
  closure.
- **Location:** `crates/mokly-graph/src/closure_walk.rs:75-79`,
  `crates/mokly-server/src/comparison_capture.rs:181`,
  `crates/mokly-server/src/comparison_files.rs:84-92`,
  `crates/mokly-static/src/comparison_embeds.rs:13`, and
  `docs/protocol/mokly-public-closure.md:61`.
- **Reason:** The review found the problem in code that the branch did not
  change, and nobody reproduced it.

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
- **Background:**
  - A screen can embed another catalogue document through `iframe`,
    `object`, or `embed`. `crates/mokly-graph/tests/url_tests.rs:91` tests
    an iframe embed. `crates/mokly-compare/src/css_documents.rs:51` treats
    all three elements as embedding.
  - The closure walk skips a target that is a catalogue document, at
    `crates/mokly-graph/src/closure_walk.rs:75-79`. The rule "The walk stops
    at a catalogue page link" in `docs/protocol/mokly-public-closure.md:61`
    keeps one closure from rendering the whole catalogue. That reason holds
    for navigation links, but a pane loads an embedded document.
  - Serve's selected capture copies each requested document and the edges
    of its closure, at `crates/mokly-server/src/comparison_capture.rs:181`.
    So it never stores an embedded catalogue document.
  - A request for a missing snapshot file renders it on demand only for
    the before side of a removed entry, at
    `crates/mokly-server/src/comparison_files.rs:84-92`.
  - A static build writes no after snapshot. It skips a before snapshot
    whose bytes equal its current page. It keeps each document that a before
    document or a copied public file embeds through `iframe[src]`,
    `frame[src]`, `object[data]`, or `embed[src]`, also inside a `srcdoc`
    document. `docs/protocol/mokly-comparison-serving.md:71-76` requires
    this.
  - The static build finds these documents with its own scan, in
    `crates/mokly-static/src/comparison_embeds.rs`, not with the closure.
    Since commit `10379ccb7`, the writer neither reads nor scans an equal
    before document without a frame element, at
    `crates/mokly-static/src/comparison_files.rs:56-58`. Such a document
    embeds nothing, so the set of embedded documents stays the same. The
    scan reads every other before document, and every copied public file except
    the types that a browser never renders as a document: stylesheets,
    scripts, JSON, plain text, and binary media such as raster images,
    audio, video, and fonts. It also reads a file whose type it cannot name.
    `static_generation_keeps_only_different_or_required_before_documents` in
    `crates/mokly-static/src/_tests_/comparison/marker_tests.rs:30` tests it.
    So static comparisons still show embedded documents.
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
    document, by element kind, and keep stopping at navigation links.
    Static output, Serve capture, Changes evidence, and every snapshot rule
    then use one list of what a pane loads, in place of the static build's
    own scan in `crates/mokly-static/src/comparison_embeds.rs`. This changes
    the closure rule of `docs/protocol/mokly-public-closure.md`. The closure
    reads a public file as HTML only when its name ends in lowercase `.html`
    or `.htm`, at `crates/mokly-graph/src/resource_edges.rs:27`. So C alone
    brings back a loss that the static scan fixed: an equal catalogue page
    that only a public wrapper such as `bridge.HTML` or `bridge.shtml` embeds
    loses its before snapshot, and the wrapper's nested frame shows a
    missing page in the before pane. C needs the fix of
    [mixed-case-public-html.md](./mixed-case-public-html.md) first: its
    option D, or its option C with `.shtml` in its list. Its option B leaves
    `.shtml` files unwalked. Effort: Large (estimate).
- **Left out:** A new build error for embedded catalogue documents. It
  breaks an input that `url_tests.rs:91` tests.
- **Wider fix:** C. One list of loaded files serves every writer and every
  snapshot rule.
- **Previous examples:** `crates/mokly-compare/src/css_documents.rs:51-80`
  reads `iframe[src]`, `object[data]`, `embed[src]`, and `srcdoc` itself, to
  match stylesheets in embedded documents, beside the closure.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md):
    each of its options keeps the embedded documents, and its options B and
    C can use the list that option C here records.
  - [duplicate-head-closure-walk.md](./duplicate-head-closure-walk.md): the
    closure read of Serve's selected capture at
    `crates/mokly-server/src/comparison_capture.rs:177`. Option B here
    changes the loop at line 181 after that read, and option C changes the
    closure walk. Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the closure's
    lowercase HTML test at `crates/mokly-graph/src/resource_edges.rs:27` and
    `crates/mokly-graph/src/closure_target.rs:69`. Option C here waits for
    its option D, or its option C with `.shtml` in its list, or it drops the
    nested pages of mixed-case public wrappers.
  - [background-base-render-pool.md](./background-base-render-pool.md): it
    names `capture_side` in `crates/mokly-server/src/comparison_capture.rs`,
    the function whose loop at line 181 option B here changes. Neither item
    waits for the other.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B moves the embed scan of the document loop of `write_before`, at
    `crates/mokly-static/src/comparison_files.rs:62`, into the consumer of the
    ordered stream. Option C here replaces that scan. Neither item waits for
    the other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    the CSS evidence reads embedded documents with its own element list, at
    `crates/mokly-compare/src/css_documents.rs:51`, which leaves out `frame`.
    Since commit `916e7997d`, the shared list of the elements that load an
    embedded document is `source_attribute` in
    `crates/mokly-html/src/embeds.rs`. Option C there moves the CSS evidence
    onto it, and option C here can use it for its edges "by element kind".
    Neither item waits for the other.
- **Recommendation:** C. It fixes Serve and Changes evidence, and it gives
  the static build one list of what a pane loads. B fixes Serve alone
  without a protocol change.
- **Action:** ask the user, because option C changes the closure rule of a
  protocol page, and the evidence change alters which views Changes lists.
