# A base address alone keeps every before snapshot

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`, the wider fix of finding 6
  of review round 2.
- **Location:** `crates/mokly-static/src/comparison_embeds.rs:108-121`
  (`effective_base`) and `:77-106` (its caller `collect_tree`),
  `crates/mokly-html/src/embeds.rs:21` (`holds_embed_markup`),
  `crates/mokly-static/src/comparison_pass_files.rs:55` (the scan decision
  of the build, in `BeforeFiles::write`),
  `crates/mokly-static/src/_tests_/comparison/embed_tests.rs:196-205` (the
  test case "generated base"), and the before side rule in
  `docs/protocol/mokly-comparison-serving.md:116-121`.
- **Reason:** The fix narrows a rule of the before side protocol that commit
  `deb0bcc13` added on 2026-12-02, so it needs the user.

- **Terms:**
  - **Before snapshot:** the saved HTML of a document from the comparison's
    base commit, in the comparison generation of `build` and `publish`.
  - **Embed scan:** `EmbeddedDocuments` in `comparison_embeds.rs`. It finds
    the before snapshots that a before document or a copied public file
    loads in a frame.
  - **Keep-all fallback:** the scan's `retain_all` flag. With it, the
    generation keeps every before snapshot that it holds.
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
- **Background:**
  - The before side rule, at
    `docs/protocol/mokly-comparison-serving.md:112-121`, says: "When the
    build cannot resolve such a local address or `<base href>`, or such an
    address under `mokly-generated/` names no before document or resource,
    the generation keeps every before snapshot." The addresses are the
    nested-frame addresses of a kept document, or of a public file that a
    kept document reaches, at `:98-99`. Its reason: "An address that the build cannot read costs
    extra copies, never a broken pane." Commit `deb0bcc13` added the rule.
  - `effective_base` runs for every document that the scan reads. It sets
    the fallback when the document's `<base href>` cannot be resolved, for
    example a relative address that leaves the artifact root. It does so
    also when the document holds no element that loads another document.
  - The document safety rules reject some base addresses, such as `/`, in
    `crates/mokly-html/src/url_safety.rs`. A relative address that leaves
    the artifact root passes them.
  - An equal before document has the same route and bytes as its current
    page. The build holds the bytes of each equal before document, and it
    never renders one again.
  - The build scans each before document that differs from its current
    page. It scans an equal before document only when `holds_embed_markup`
    finds an element that loads another document, or a `base` element. So a
    document whose only embed markup is a `base` element still starts the
    fallback.
  - A design call of the branch `calummoore/conductive-snapshot-capture-5knn`
    made its comparison fact `before_embed_markup` count the `base` element.
    So such a document still started the fallback, as under the writer of
    commit `deb0bcc13`. That branch merged as commit `90509eac9` on
    2026-12-02. Commit `ddb4bd310` of #734 deleted that fact, and the build now calls
    `holds_embed_markup` itself.
  - None of the 6,868 current pages of Conductive pull request #709 holds a
    `base` element.
- **Problem:** A document whose only embed markup is a `base` element loads
  no other document, so no address resolves against its base. When that
  base cannot be resolved, the generation still keeps every before
  snapshot, which no frame and no pane loads.
- **Impact if no action:** A catalogue with one such page copies every equal
  before document into the generation of each build with a comparable or
  removed entry. No pane breaks.
- **Root question:** Should an unresolvable `<base href>` keep every before
  snapshot when no address of its document resolves against it?
- **Options:**
  - **A.** Change nothing. The fallback stays as the before side rule says,
    and `holds_embed_markup` keeps counting the `base` element. A catalogue
    with such a page keeps every before snapshot. Effort: Small.
  - **B.** Narrow the fallback. Keep every before snapshot for an
    unresolvable `<base href>` only when an embed address of the same
    document, or of one of its `srcdoc` documents, resolves against that
    base. Resolve the base at the first embed element in `collect_tree`.
    `holds_embed_markup` then counts only the elements that load another
    document, so the build no longer scans an equal page whose only embed
    markup is a `base` element. Change the before side rule and the READMEs
    of `mokly-static` and `mokly-html`.
    - The test case "generated base" of
      `unresolved_local_addresses_keep_all_buffered_and_spilled_documents`
      holds an equal page whose only embed markup is
      `<base href='../../../../'>`. Today it expects every held before
      document. B changes it to expect no before document. Effort: Medium.
- **Left out:**
  - Rejecting such a base address in the document safety rules. It would
    fail builds that work today.
- **Wider fix:** B. The scan then acts only at the elements of the one list
  in `crates/mokly-html/src/embeds.rs`, and `holds_embed_markup` reads the
  same list, so the scan decision of the build and the scan cannot drift.
- **Previous examples:** None in this repository.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md):
    every option there keeps the scan fallback that B here narrows. Neither
    item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md):
    it names the test
    `unresolved_local_addresses_keep_all_buffered_and_spilled_documents`, and
    B here changes a case of the same test. Neither item waits for the
    other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its
    Background copies the fallback for an unresolvable `<base href>`, at
    `comparison_embeds.rs:116-119`, which B here narrows. Neither item waits
    for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    its Background lists the same fallback as an exception of the generation
    layout, which B here narrows. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): both
    items change the scan fallback in `comparison_embeds.rs`. Its option C
    keeps the fallback for an address that the closure cannot resolve.
    Neither item waits for the other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    both items change `collect_tree`, at `comparison_embeds.rs:77-106`, and
    build on the element list in `crates/mokly-html/src/embeds.rs`. Neither
    item waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    a weak link, the same function. Its option B changes the usage save of
    `BeforeFiles::write` at other lines. Neither item waits for the other.
- **Recommendation:** B. It removes copies that no reader loads, and it
  gives `holds_embed_markup` and the scan one list.
- **Action:** decide after merge, because B narrows the before side rule of
  `docs/protocol/mokly-comparison-serving.md`, a requirement on `origin/main`,
  and no recorded user decision covers that change.
