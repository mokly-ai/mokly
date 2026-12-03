# A base address alone keeps every before snapshot

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`, the wider fix of finding 6
  of review round 2.
- **Location:** `crates/mokly-static/src/comparison_embeds.rs:94-107`
  (`effective_base`, which sets the keep-all fallback) and `:64` (its caller
  `collect_tree`), `crates/mokly-html/src/embeds.rs` (`holds_embed_markup`),
  `crates/mokly-compare/src/comparison_consumer.rs` (where the comparison
  sets `before_embed_markup`), and the before side rule in
  `docs/protocol/mokly-comparison-serving.md:102-107`.
- **Reason:** The fix narrows a rule of the before side protocol that
  workspace 443 decided, so it needs the user.

- **Terms:**
  - **Before snapshot:** the saved HTML of a document from the comparison's
    base commit, in the comparison generation of `build` and `publish`.
  - **Embed scan:** `EmbeddedDocuments` in `comparison_embeds.rs`. It finds
    the before snapshots that a before document or a copied public file
    loads in a frame.
  - **Keep-all fallback:** the scan's `retain_all` flag. With it, the
    generation keeps every before snapshot that it holds.
- **Background:**
  - The before side rule says: "When the build cannot resolve a local
    address or `<base href>`, or a local address under `mokly-generated/`
    names no before document or resource, the generation keeps every before
    snapshot." Its reason: "An address that the build cannot read costs
    extra copies, never a broken pane."
  - `effective_base` runs for every document that the scan reads. It sets
    the fallback when the document's `<base href>` cannot be resolved, for
    example a relative address that leaves the artifact root. It does so
    also when the document holds no element that loads another document.
  - The document safety rules reject some base addresses, such as `/`, in
    `crates/mokly-html/src/url_safety.rs`. A relative address that leaves
    the artifact root passes them.
  - The writer reads an equal before document only when the comparison fact
    `before_embed_markup` is true. Design call 8 of the branch's plan made
    that fact count the `base` element, so that such a document still starts
    the fallback, as in workspace 443.
  - None of the 6,868 current pages of Conductive pull request #709 holds a
    `base` element.
- **Problem:** A document whose only embed markup is a `base` element loads
  no other document, so no address resolves against its base. When that
  base cannot be resolved, the generation still keeps every before
  snapshot, which no frame and no pane loads. The writer also reads every
  equal document with a `base` element, only to find such a base.
- **Impact if no action:** A catalogue with one such page copies every equal
  before document into the generation of each build with a comparable or
  removed entry, and that build renders each of them again. No pane breaks.
- **Root question:** Should an unresolvable `<base href>` keep every before
  snapshot when no address of its document resolves against it?
- **Options:**
  - **A.** Change nothing. The fallback stays as the before side rule says,
    and the fact keeps counting the `base` element. Effort: Small.
  - **B.** Narrow the fallback. Keep every before snapshot for an
    unresolvable `<base href>` only when an embed address of the same
    document, or of one of its `srcdoc` documents, resolves against that
    base. Resolve the base at the first embed element in `collect_tree`.
    The fact then counts frame elements only, so an equal page with only a
    `base` element takes the Skip path again. Change the before side rule,
    the READMEs of `mokly-static`, `mokly-compare`, and `mokly-html`, and
    the engine case `rooted` in
    `crates/mokly-compare/tests/document_facts_engine_tests.rs`. Add a
    writer case in which a page with only such a base keeps no extra
    snapshot. Effort: Medium.
- **Left out:**
  - Rejecting such a base address in the document safety rules. It would
    fail builds that work today.
  - One scan that the comparison and the writer share. Decision 1 of the
    branch's plan chose the facts over a shared parser.
- **Wider fix:** B. The scan then acts only at the elements of the one list
  in `crates/mokly-html/src/embeds.rs`, and the fact reads the same list, so
  the Skip decision and the scan cannot drift.
- **Previous examples:** None in this repository.
- **Related:**
  - [frame-fact-defaults-to-skip.md](./frame-fact-defaults-to-skip.md): it
    changes the same fact. Under B there, the fact becomes a proof that a
    scan finds nothing. Neither item waits for the other.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    passes call the writer's selection decisions unchanged. B here changes
    which equal documents the first pass reads. Neither item waits for the
    other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md):
    every option there keeps the scan fallback that B here narrows, and its
    options B and D hold a document by route when `before_embed_markup` is
    false. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its
    Background copies the fallback for an unresolvable `<base href>`, at
    `comparison_embeds.rs:102-105`, which B here narrows. Neither item waits
    for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    its Background lists the same fallback as an exception of the generation
    layout, which B here narrows. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): both
    items change the scan fallback in `comparison_embeds.rs`. Its option C
    keeps the fallback for an address that the closure cannot resolve.
    Neither item waits for the other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    both items change `collect_tree`, at `comparison_embeds.rs:64-92`, and
    build on the element list in `crates/mokly-html/src/embeds.rs`. Neither
    item waits for the other.
- **Recommendation:** B. It removes copies that no reader loads, and it
  gives the fact and the scan one list.
- **Action:** ask the user, because B narrows a rule of the before side
  protocol that workspace 443 decided.
