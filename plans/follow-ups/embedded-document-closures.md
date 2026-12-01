# Closures skip catalogue documents that a pane embeds

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Large (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from round 2 of the review of branch
  `calummoore/startup-performance-optimization`: an outside-scope note,
  finding 3, and a new problem of its check.
- **Location:** `crates/mokly-graph/src/closure_walk.rs:75-79` and `:85`,
  `crates/mokly-server/src/comparison_capture.rs:177-181`,
  `crates/mokly-server/src/comparison_files.rs:84-91`, and
  `docs/protocol/mokly-public-closure.md:61-62`.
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
    a reviewer opens a comparison of one entry.
  - **Pane:** one side of a comparison. The viewer shows the snapshot HTML
    in a frame, with a base address on that side.
- **Background:**
  - A screen can embed another catalogue document through `iframe`,
    `object`, or `embed`. `crates/mokly-graph/tests/url_tests.rs:91` tests
    an iframe embed. `crates/mokly-compare/src/css_documents.rs:51` treats
    all three elements as embedding.
  - The closure walk skips a target that is a catalogue document, at
    `crates/mokly-graph/src/closure_walk.rs:75-79`. The rule "The walk stops
    at a catalogue page link" in `docs/protocol/mokly-public-closure.md:61-62`
    keeps one closure from rendering the whole catalogue. That reason holds
    for navigation links, but a pane loads an embedded document.
  - Serve's selected capture copies each requested document and the edges
    of its closure, at `crates/mokly-server/src/comparison_capture.rs:177-181`.
    So it never stores an embedded catalogue document.
  - A request for a missing snapshot file renders it on demand only for
    the before side of a removed entry, at
    `crates/mokly-server/src/comparison_files.rs:84-91`.
  - At commit `c3e1026b3`, a static build writes every document to both
    snapshot sides, in `side` at
    `crates/mokly-static/src/comparison_files.rs:22`. So static comparisons
    still show embedded documents.
  - The skip also comes before the evidence record at
    `crates/mokly-graph/src/closure_walk.rs:85`. So a change to an embedded
    document records no resource evidence for the host view.
  - On 2026-11-28 the user chose that a build with Changes writes snapshots
    only for comparable and removed entries, and that it also writes each
    catalogue document that a kept document embeds, on the same side and
    transitively, with one embed walk of
    `crates/mokly-compare/src/css_documents.rs:51-87`. The section Comparison
    engine of `docs/protocol/mokly-changes-serving.md` states the rule. The
    static output therefore keeps the embedded documents of a pane through
    that walk, not through the closure.
- **Problem:** In Serve, a comparison pane that embeds a catalogue document
  requests a snapshot file that the selected generation does not hold. The
  static rule of 2026-11-28 keeps embedded documents through the embed walk,
  so the gap is Serve's selected capture and the Changes evidence.
- **Impact if no action:** Serve comparison panes show an empty frame where
  the embedded document belongs. Changes can also show a host view as
  Unmodified when only its embedded document changed.
- **Root question:** How does each comparison generation keep every file
  that a pane loads, including the catalogue documents that it embeds?
- **Options:**
  - **A.** Change nothing. Effort: Small.
  - **B.** In Serve's selected capture, also copy each catalogue document
    that a captured document embeds, on the same side and transitively,
    with its closure. Effort: Medium (estimate).
  - **C.** Let the closure record each embedding edge to a catalogue
    document, by element kind, and keep stopping at navigation links.
    Static output, Serve capture, Changes evidence, and every snapshot rule
    then use one list of what a pane loads. This changes the closure rule of
    `docs/protocol/mokly-public-closure.md`. Effort: Large (estimate).
- **Left out:** A new build error for embedded catalogue documents. It
  breaks an input that `url_tests.rs:91` tests.
- **Wider fix:** C. One list of loaded files then serves Serve's capture,
  the Changes evidence, and the static rule, which uses the embed walk
  today.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/unread-comparison-snapshots.md`: the
    static snapshot rule. Under the choice of 2026-11-28 it keeps embedded
    documents through the embed walk.
  - [skip-equal-before-snapshots.md](./skip-equal-before-snapshots.md) and
    [equal-before-snapshot-embedded-documents.md](./equal-before-snapshot-embedded-documents.md):
    the same embedded documents. A shared document that another before
    document embeds needs its own before file, which the embed walk finds.
  - [duplicate-head-closure-walk.md](./duplicate-head-closure-walk.md): the
    same code. It walks the closure of the selected capture at
    `crates/mokly-server/src/comparison_capture.rs:177`, which option B
    changes.
  - [follow-up-effort-grade-mismatch.md](./follow-up-effort-grade-mismatch.md):
    it lists this item among the items whose first-line Effort differed from
    the recommended option. This item gives Large since 2026-12-01.
- **Recommendation:** C. It fixes Serve and the Changes evidence with one
  list of what a pane loads, and the static rule can use the same list. B
  fixes Serve alone without a protocol change.
- **Action:** ask the user, because option C changes the closure rule of a
  protocol page, and the evidence change alters which views Changes lists.
