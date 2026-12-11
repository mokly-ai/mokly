# Viewer keeps the old source-path resolver

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-18, from PR #333, post-push review finding 1.
- **Location:** `packages/viewer/src/shell/details_rows.tsx:77` and `:91-93`,
  `packages/viewer/tests/document_details.test.tsx:96`,
  `packages/viewer/src/shell/README.md:128-134`,
  `packages/viewer/src/catalogue/index_reader.ts:25`,
  `packages/viewer/src/host/types.ts:196-203`,
  `packages/viewer/src/catalogue/sources.ts:132` and `:163`,
  `crates/mokly-model/src/projection.rs:49`,
  `crates/mokly-model/src/projection_details.rs:33`,
  `docs/protocol/mokly-documents.md:183`, and
  `docs/protocol/mokly-format-versions.md:57-58`.
- **Reason:** Removing the lookup deletes live viewer code, which needs the
  user's approval. On 2026-11-18, the user deferred this choice to a later
  batch.
- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Catalogue index:** The JSON records that Mokly gives to its published
    viewer.
  - **`relatedDocs`:** An entry's ordered related-document references and
    display labels.
  - **`mock:` reference:** A link value that identifies a catalogue entry by
    its catalogue path.
- **Background:**
  - The Rust producer replaces exact discovered Document source paths with
    `mock:{catalogue path}` references. Comparison metadata calls the same
    resolver with its existing move mapper. Other labels and their order
    stay unchanged. Removed records keep their base-authored labels.
  - The viewer reads references in `details_rows.tsx:91`. The next two lines
    scan current documents for a `details.sourcePath` that equals a plain
    value. A match becomes a link labelled with the document's title.
  - The test at `document_details.test.tsx:96` supplies a raw source path
    and requires that link. It also checks plain labels for removed
    documents, unmatched values, and removed entries.
  - Releases 0.18.0 and 0.19.0 wrote index version 9 with raw source paths.
    At both releases, `projection_records::metadata` copied authored
    `related_docs` unchanged. Both releases used catalogue index version 9.
  - On 2026-12-01, when the smaller catalogue JSON branch stated index 10
    and entry detail 5 in the protocol docs, the viewer's version gate accepts version 9 and copies its
    content. The published package exports `MoklyViewer`. Its public `index`
    prop accepts an object or a URL through `host/types.ts` and
    `catalogue/sources.ts`. So at that point, released version-9 indexes
    still reached the lookup.
  - Since #646, commit `a52bb078a` of 2026-12-02, the viewer gate reads
    only catalogue index version 10, and release v0.25.0 shipped it.
    The tag `v0.25.0` sets `CATALOGUE_INDEX_VERSION` to 10 in
    `packages/viewer/src/catalogue/index_reader.ts`. The gate is 10 on `main` at `0a83e6a0a` and 11 on the
    branch `calummoore/json-optimisation-plan-4bg8`, at `packages/viewer/src/catalogue/index_reader.ts:11`.
    So no version-9 index reaches the lookup on `main`, in v0.25.0 and
    later, or on the branch `calummoore/json-optimisation-plan-4bg8`.
  - `packages/viewer/docs/concepts/README.md:24-25` (section "Catalogue sources") tells hosts to supply
    Mokly's files unchanged. Released indexes meet that rule. Mokly Cloud
    also shows retained publications through one viewer. Its
    `packages/app/package.json` names `@mokly/viewer` `0.27.0` on 2026-12-10, at the head of the smaller catalogue JSON branch, the
    version of the workspace package, so the cloud runs `packages/viewer` of
    this repository.
  - On 2026-11-30 the user chose one format change. It uses catalogue index
    version 11 and entry detail version 5. It moves the related docs from the
    index to the entry detail. That change does not remove the lookup or
    change its test.
  - The version 10 gate of #646 already rejects every version-9 index. So
    since v0.25.0 no index of release 0.18.0 or 0.19.0 reaches the lookup,
    and Mokly Cloud shows its stored version-9 publications with the version
    error.
  - `packages/viewer/src/shell/README.md:128-134` describes the lookup: a
    related doc links "in Serve and the static build, the source path of a
    current document". A removal of the lookup also edits that sentence.
- **Problem:** The viewer retains a live source-path lookup that duplicates
  the new Rust resolver. The documents protocol says every value without a
  reference stays a display label. The format protocol says no stored-state
  converter or fallback exists at any boundary.
- **Impact if no action:** New output shows the correct links. Since the
  version 10 gate of v0.25.0, no version-9 index reaches the lookup, so the
  lookup is a second matching rule that no accepted index needs. The
  shared producer resolver does not retire the viewer's second matching
  rule. The viewer protocol names a second copy of rules in the viewer as a
  drift risk, for the read-model checks, in
  `docs/protocol/mokly-viewer.md:56-61`.
- **Root question:** Does the viewer keep its own source-path rule for
  related documents, beside the resolver of the producer?
- **Options:**
  - **A.** Remove the source-path lookup. Update its stale comment and the
    current-document test name. Give that test the projected `mock:`
    reference for its current document. Keep every removed-entry and
    unmatched-label assertion. Older catalogues of index version 9 held raw
    paths, but the version 10 gate of #646, in v0.25.0 and on `main`, already
    rejects them, and the stored version-9 publications of Mokly Cloud with
    them. Remove the documents status line when the rule is
    implemented. This removes live functionality and needs approval.
    Effort: Small.
  - **B.** Keep the lookup as an explicit compatibility rule. Update the
    documents protocol and the no-fallback rule in the format protocol.
    Record the user decision and when the exception ends. The matching
    rule stays in Rust and TypeScript. Effort: Small.
  - **C.** Keep the lookup until the next index format number. Keep a
    documents status line linked to this item. Remove the lookup and
    change its test in that format change. The version 10 gate of
    #646 already rejects the indexes that need the lookup. The change that raises the index
    to version 11 is that format change, but it has no step that removes the
    lookup or changes its test, so C adds that step to it. Effort: Small.
- **Left out:**
  - Raise the catalogue index to version 11 only to remove the lookup. The
    change chosen on 2026-11-30 already makes that raise, so this option
    adds nothing that A and C lack.
  - Moving the lookup to another viewer boundary keeps the same
    behaviour and protocol conflict. The existing lookup already occupies
    one branch.
  - Rewriting stored Mokly Cloud data is a converter that the format
    protocol forbids.
  - A tagged reference format reopens the selected `mock:` representation
    without improving this compatibility choice.
  - Changing nothing leaves the protocol conflict without a record.
- **Wider fix:** None. The shared plans rule already requires consumers to
  move to the replacement mechanism. Its exception for published exports
  and stored user data requires the user. No new rule or gate is needed.
- **Previous examples:** PR #131, commit `c4138a0b9`, added the viewer
  lookup as a feature. PR #281, commit `f08d02dfb`, adapted it when the
  Rust producer took over viewer calculations.
- **Related:**
  - [usage-record-format-versions.md](./usage-record-format-versions.md):
    the same format change. Option C here waits for the raise of the
    catalogue index to version 11 on the branch `calummoore/json-optimisation-plan-4bg8`, which
    also carries the Storybook usage rules that option A there asked to raise. No option
    here raises the number itself. Neither item waits for the other.
  - [shell-readme-length.md](./shell-readme-length.md): the same file. Its
    option D moves the mechanics paragraphs of
    `packages/viewer/src/shell/README.md`, among them the `details_rows.tsx`
    paragraph at lines 128-134 that A here edits. The change that lands
    second updates the other's text. Neither item waits for the other.
- **Recommendation:** A. One function change and one changed test input
  reach the protocol end state, and the index version 10 gate already
  rejects the catalogues that needed the lookup.
- **Action:** decide after merge, because A deletes the source-path lookup that the published viewer runs, live functionality on `origin/main` that no recorded decision lets the agent remove.
- **Done when:** The viewer has one matching rule for related documents,
  its test follows that rule, and the status line of
  `docs/protocol/mokly-documents.md` that links this item is gone.
