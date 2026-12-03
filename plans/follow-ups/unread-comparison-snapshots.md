# Builds write snapshots that no reader opens

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 2 of the closed "Index and Ownership
  File Sizes" workspace, the proposed fifth decision and an outside-scope
  note of the closed "dedup 4" workspace, all of 2026-10-27. Updated on
  2026-12-02, when the branch `calummoore/comparison-copies-by-reference-nvrk`
  removed the after snapshots and the repeated before snapshots. Corrected on
  2026-12-02 after finding 52 of the review of that branch: options B and C
  keep every view of a compared row.
- **Location:** `crates/mokly-static/src/comparison_files.rs:37-98`
  (`write_before`) and `:117-125` (the page and Markdown document case of
  `same_document`), `crates/mokly-static/src/comparison_embeds.rs:14`
  (`EmbeddedDocuments`), `crates/mokly-compare/src/projection_context.rs:87-100`
  (`eligible`), `crates/mokly-compare/src/projection_workspace.rs:72` (the
  row flag `workspace.comparisonEligible`),
  `crates/mokly-static/src/comparison_deferred.rs:22-98`
  (`DeferredDocuments`), `docs/protocol/mokly-comparison-serving.md:62-92`
  (Before Side Of A Build), `docs/protocol/mokly-changes-serving.md:50-53`,
  and `docs/protocol/mokly-export.md:136-139`.
- **Reason:** Each fix changes the before side rule of a protocol page, and
  the user has not chosen an option.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that a build with Changes
    writes. It holds the before side under `snapshots/before/`, the viewer's
    two faces, and the details and previews of removed entries.
  - **Before resource:** a stylesheet, an asset, or a public file that a
    before document reaches. The generation holds it under
    `snapshots/before/`.
  - **Compared row:** the canvas frames of one screen, component, or
    component variant, when a reader can open their comparison. One eligible
    shown view makes the whole row compare, under
    `docs/protocol/mokly-changes-controls.md:16-28`.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page. The build writes no
    before snapshot of its document unless a before document or a copied
    public file embeds it, or the embed scan meets a local address or base
    that it cannot resolve or an address under `mokly-generated/` that names no
    planned document and no generated resource. The marker stays in both
    cases under the [same document rule](../../docs/protocol/mokly-entry-details.md#same-document).
  - **`DocumentComparison`:** the record that the view comparison of the
    build keeps for each compared document, pages and Markdown documents
    included, in `crates/mokly-compare/src/comparison_types.rs:31-49`. Its
    fact `same_document` says that both sides hold its route with the same
    bytes. Its fact `before_embed_markup` says that the before document
    holds a frame element or a `base` element. It is not the comparison
    record of a view that `docs/protocol/mokly-removed-previews.md:91-92`
    names.
- **Background:**
  - A build writes no after snapshot. Under
    `docs/protocol/mokly-comparison-serving.md:62-92`, `write_before` skips
    two kinds of before snapshot:
    - The snapshot of a marked view.
    - The snapshot of a current page or Markdown document whose entry has the
      same path on both sides, and whose before bytes equal its current page
      without the frame probe parts.
  - The writer reads no head document. It takes byte equality from the
    comparison result. It renders and writes each document that fails the
    equality rules at `crates/mokly-static/src/comparison_files.rs:48-73`.
    It scans each equal document whose `DocumentComparison` shows a frame
    element or a `base` element, the fact `before_embed_markup`. It holds the
    bytes when the scan has yet to retain that document. It defers other
    equal documents by route.
  - A skipped snapshot stays when a before document or a copied public file
    loads it in a nested frame at any depth, as a browser reads that file:
    the `srcdoc` document, or else the `src`, of an HTML `iframe`, the `src`
    of a `frame` or an `embed`, or the `data` of an `object`. It also stays
    when a removed entry's preview reads it. The build keeps every before
    snapshot when it cannot resolve a local embed address or `<base href>`,
    or when an address under `mokly-generated/` names no planned document
    and no generated resource. `EmbeddedDocuments::check_resources`, at
    `crates/mokly-static/src/comparison_embeds.rs:37-43`, finds the second
    case, under `docs/protocol/mokly-comparison-serving.md:77-79`.
    Every other before snapshot stays, such as the snapshots of changed
    documents and of moved, case-renamed, and removed entries.
  - The build also writes every before resource and the viewer's two faces.
  - An eligible view is one of these:
    - A Changed view.
    - A Removed view of a component.
    - An Unmodified view whose usage holds a changed component that the entry
      detail's `relatedComponents` names. The detail must mark the entry
      comparison-eligible.
  - The viewer compares a whole row. In a compared row, it requests the before
    document of every shown view that was not added, also of an Unmodified
    view, in `packages/viewer/src/shell/comparison_eligible_frames.ts:162` and
    `packages/viewer/src/shell/comparison_selection.ts:89-98`. It loads the
    pane documents of a row with one `Promise.all`, in
    `packages/viewer/src/shell/comparison_documents.ts:129-133`. So one
    missing file fails the comparison of the whole row.
  - The viewer reads a before snapshot only for a view of a compared row and
    for the previous version of a removed entry. A nested frame of a before
    document reads the document that it embeds. The before pane of a marked
    view reads the current document, but its resources resolve on the before
    side.
  - An Unmodified view carries no marker when its before bytes differ from
    its current page. An `ignored-only` view differs only inside paired
    `<mokly-ignore>` regions, under
    `docs/protocol/mokly-changes-serving.md:142-145`. The comparison material
    also ignores attribute order and collapses whitespace, in
    `crates/mokly-compare/src/material.rs:153` and `:158-169`. In a compared row,
    such a view needs its before snapshot. Outside a compared row, no reader
    opens it.
  - Each entry detail publishes a row flag. `workspace.comparisonEligible` is
    true when the entry "can be compared", under
    `docs/protocol/mokly-shell-delivery.md:138-139`. The build sets it on each
    current detail before `write_before` runs, in
    `crates/mokly-static/src/assembly.rs:151-152` and
    `crates/mokly-compare/src/projection_workspace.rs:72`. It is true for a
    component that changed or was removed, for a screen with a Changed view,
    and for an entry whose views use a changed component. So it is true for
    each row that a selection can compare. In each build of `examples/basic`
    on 2026-12-02, all 220 current screen and component details carried
    `workspace`.
  - Pages and Markdown documents have no comparison pane.
    `docs/protocol/mokly-removed-previews.md:91-92` says that they have no
    comparison record, the record of a compared view. Each of them still has
    a `DocumentComparison` with its two facts. So only a nested frame or a
    removed preview reads the before snapshot of a page or a Markdown
    document.
  - On 2026-12-02, the branch at `2b3abade3` built `examples/basic`:
    - With the base equal to `HEAD`, no view changed and no entry was
      removed. The generation held 56 files of 418,245 bytes: 54 before
      resources and the two faces. No reader opens any of them. They were
      4.3% of the 1,297 output files and 1.1% of its 38,890,134 bytes.
    - With three small changes on that base, the generation held 20 before
      snapshots. All 20 belong to views of compared rows: 12 Changed views,
      and 8 Unmodified views that use the changed component
      `example/components/workspace-panel`.
    - With the older base `551d378db`, the generation held 544 before
      snapshots of 14,159,303 bytes. 394 belong to removed entries, and 148
      to Changed views. The other 2, of 48,577 bytes, are the before
      snapshots of 2 current Markdown documents that no before document
      embeds. No reader opens them. The whole output was 2,160 files and
      103,292,200 bytes.
  - On 2026-10-27, 19 of 32 entries in the browser comparison fixture were
    comparable. Writing only comparable entries saved 30,464 bytes in that
    run. `tests/helpers/comparison_catalogue.ts` writes the fixture.
  - Serve captures only the entry that a reviewer selects, so Serve has no
    such waste. Its selected generations already miss embedded documents,
    as [embedded-document-closures.md](./embedded-document-closures.md) says.
  - The cloud receiver accepts a generation without a before snapshot for
    each view. It checks only that comparison files sit under the generation
    root, in `crates/mkc-mokly-contract/src/bundle_validation.rs:104-141`.
    That check also passes when no file sits under the root. On 2026-10-27,
    Mokly Cloud rejected uploads with missing compared documents. On
    2026-11-03, commit `908484d2` of `mokly-ai/mokly-cloud` removed the
    receiver's `review.json` reader. The receiver reads Changes from the
    index. The
    [earlier cloud item](https://github.com/mokly-ai/mokly/blob/be242a628db21c24212b105c5a1f7277de2e8a29/plans/follow-ups/cloud-without-review-json.md?plain=1)
    tracked that work.
- **Problem:** A build with Changes still writes before files that no reader
  opens:
  - When no row compares and no entry is removed, it writes every before
    resource and the two faces.
  - It writes the before snapshot of each current page or Markdown document
    whose bytes differ, also when nothing embeds it.
  - It writes the before snapshot of each unmarked Unmodified view outside a
    compared row. An example is the `ignored-only` views of the screens that
    share a `<mokly-ignore>` region whose content changed.
- **Impact if no action:** In the example, unread files are 1.1% of the
  output bytes and 4.3% of its files when no view changed. A catalogue with
  large images, many changed Markdown documents, or many `ignored-only` views
  writes more of them, and it reaches the 60,000-file upload limit of
  `docs/protocol/mokly-upload-validation.md:52` sooner.
- **Root question:** Which before files must a build write so that every
  comparison and previous version that a host can open still loads?
- **Options:**
  - **A.** Change nothing. A deployment that needs no Changes builds with
    `--no-changes`, which writes no generation. Effort: Small.
  - **B.** Write the before snapshot of a view only when the view is not
    marked and not added, and its entry detail sets
    `workspace.comparisonEligible`. Also write every before snapshot of a
    removed entry, and each document that a before document or a copied
    public file embeds. Write the before snapshot of a page or a Markdown
    document only in those two cases, as D does. Keep every before resource.
    Keep the scan fallback that retains all before documents.
    - Keep every before snapshot of a moved or case-renamed entry, as today,
      under `docs/protocol/mokly-comparison-serving.md:84-86`. The writer
      finds the current detail of a view by the before path, at
      `crates/mokly-static/src/comparison_files.rs:50-59`. A moved or
      case-renamed entry has no detail at that path whose `before` path is
      that path, which `same_document` already tests at
      `comparison_files.rs:126-136`. For a page or a Markdown document,
      `same_document` tests that a current entry with the same path and kind
      owns the same route, at `:117-125`. B applies its rules only to an
      entry that passes these tests, and it keeps every snapshot of each
      other entry.
    - The writer reads the row flag that the build already sets, so it needs
      no copy of the viewer's comparison rule. A rare component row whose
      flag is true while no selection compares it keeps a few extra
      snapshots.
    - Like D, it holds each skipped document until the embed scan ends. Since
      commit `10379ccb7`, `DeferredDocuments::defer`, at
      `crates/mokly-static/src/comparison_deferred.rs:61-63`, holds a document
      by its route only, unread. A skipped document whose `DocumentComparison`
      shows no frame element and no `base` element gives the scan nothing, so
      that hold is enough for it. A skipped document with a frame element or
      a `base` element must be read for the scan.
    - So B changes the same rules as D: the before side rule of
      `docs/protocol/mokly-comparison-serving.md`, and the memory rule of
      `docs/protocol/mokly-export.md:136-139` when it holds the bytes of a
      skipped document that differs from its current page.
    - Test it with a screen whose mobile view is Changed by a mobile-only
      style rule and whose desktop view is `ignored-only`. In Overlay with
      both viewports, both panes of both views load, and no request fails. A
      writer that keeps only the snapshots of eligible views fails this test.
    - In the example it removes the same 2 files as D, because no unmarked
      view outside a compared row differs there. Effort: Medium (estimate).
  - **C.** Do B, with its test. Also write a before resource or a face only
    when a kept document reaches it. The current document of each marked
    view of a flagged row counts as kept, because its before pane resolves
    its resources on the before side. With no compared row and no removed
    entry, the generation holds no file. Also update
    `docs/protocol/mokly-changes-serving.md:50-53`. The writer needs the
    closure of each kept document. A missing resource shows a before pane
    without its stylesheet, so a reader can see a change that does not
    exist. Effort: Large (estimate).
  - **D.** Write the before snapshot of a current page or Markdown document
    only when a before document or a copied public file embeds it, whatever
    its bytes. Keep the other rules.
    - The embed scan is complete after the last copied public file and the
      generated resource check at
      `crates/mokly-static/src/comparison_files.rs:96`. The writer must
      defer every page and Markdown before document, also one that differs,
      until then. Keep the fallback that retains all before documents.
    - Since commit `10379ccb7`, `DeferredDocuments::defer`, at
      `crates/mokly-static/src/comparison_deferred.rs:61-63`, holds a document
      by its route only, unread. The writer renders it when the scan retains
      it, at lines 73-77 and 87-90. A page or a Markdown document whose
      `DocumentComparison` shows no frame element and no `base` element needs
      no read for the scan. D can hold it by route until the scan ends.
    - The writer must read a page or a Markdown document with a frame
      element or a `base` element for the scan. D then holds its bytes, up to 16 MiB in memory
      and the rest in the private stage. Or D drops the bytes and renders the
      document again at the end when a reader embeds it.
    - `docs/protocol/mokly-export.md:136-139` allows a hold of bytes only for
      before documents that repeat a current document. A hold by route keeps
      no bytes. So D changes that memory rule only when it holds the bytes of
      a document that differs from its current page. The second render keeps
      the rule, at the cost of one more render of each such document that a
      reader embeds. In both cases D changes the page and Markdown document
      case at `docs/protocol/mokly-comparison-serving.md:68-70`.
    - In the example it removes the 2 unread Markdown snapshots of the older
      base. It keeps the unread snapshots of unmarked Unmodified views outside
      compared rows. Effort: Small.
- **Left out:**
  - Render the before files on demand, as Serve does. A static host cannot
    render, so a comparison that it serves would fail.
  - Store each unread file once by its content address. Every unread file
    stays in the output, so it fails the goal.
  - Write only the snapshots of eligible views, and hide the other views of
    a compared row. It removes a comparison that users see now.
  - Let the viewer read the current document when a before snapshot is
    missing. `docs/protocol/mokly-shell-delivery.md:157-159` rejects that
    fallback, because a host that answers 403 or serves a fallback page then
    breaks the comparison.
- **Wider fix:** C. Then the generation holds only files that a reader can
  open.
- **Previous examples:**
  - PR #220 stopped `build` from rendering the head five times, another case
    of work that no reader used.
  - The branch `calummoore/comparison-copies-by-reference-nvrk` stopped
    writing the after snapshots and the before snapshots that repeat a
    current page. Before it, on 2026-11-01, the same example with the base
    equal to `HEAD` at `c553bd6f` had 580 views, with none comparable.
    It wrote 1,262 unread snapshots: 1,180 documents of 24,621,400 bytes
    and 82 resources. The output held 2,383 files and 56,728,211 bytes.
    The unread files counted for 44% of the output bytes and 53% of its files.
    The after documents had no frame probe parts, so their bytes differed
    from current documents and Mokly Cloud stored both. PR #629 of
    2026-11-30 made the build write each output file to its private stage
    as it makes it.
- **Related:**
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): the same
    before resources, which mostly equal their current files. One
    measurement run on a catalogue with large images can serve both items,
    so decide the before side together.
  - [embedded-document-closures.md](./embedded-document-closures.md): every
    option here keeps embedded documents through the writer's own scan in
    `crates/mokly-static/src/comparison_embeds.rs`. Its option C gives one
    list of what a pane loads, which B and C here can use.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same copy loop in `write_before`, which copies fewer files when the
    build writes fewer.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B reads the before documents of `write_before` through the ordered
    stream, in the same document loop whose writes and deferral the options
    here change. Neither item waits for the other.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    same loader, `packages/viewer/src/shell/comparison_documents.ts:129-133`,
    where one missing pane document fails the whole row. That item decides
    how a pinned pane stays in one deployment. Neither item waits for the
    other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    since commit `916e7997d`, the static embed scan in
    `crates/mokly-static/src/comparison_embeds.rs`, which every option here
    keeps, reads the shared element list `source_attribute` in
    `crates/mokly-html/src/embeds.rs`. Option C there builds on the shared
    list to select the active source for CSS evidence and the static scan.
    Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    options B, C, and D here each change the generation layout, and C also
    omits before resources and faces. If the user chooses option B there,
    each option here must keep earlier viewers correct or make them fail
    clearly. Neither item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): its
    recommended option C keeps `DeferredDocuments` and spills into one
    unnamed scratch file, so options B and D here, which hold more
    documents, spill more bytes into that file. Its option E removes
    `DeferredDocuments`. Neither item waits for the other.
  - [detail-view-match-copies.md](./detail-view-match-copies.md): options B
    and D here change `same_document`, which held a seventh copy of the view
    match rule until 2026-12-02 and now finds the marked view by its route.
    Option B here also keys its snapshot rule to the `sameDocument` marker
    that this route match sets. A change here keeps that match. Neither item
    waits for the other.
  - [frame-fact-defaults-to-skip.md](./frame-fact-defaults-to-skip.md): its
    option B replaces `before_embed_markup`, which options B and D here use
    to hold a document by route, at the same Skip decision,
    `crates/mokly-static/src/comparison_files.rs:60`. Neither item waits for
    the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): every
    option here keeps the scan fallback that keeps every before snapshot.
    Its option B narrows that fallback for an unresolvable `<base href>`,
    and `before_embed_markup` then counts frame elements only. Neither item
    waits for the other.
- **Recommendation:** D. It removes the only unread snapshots that the
  measured example writes, those of pages and Markdown documents, at the
  smallest cost and within the bounded `DeferredDocuments`. B also removes
  the unread snapshots of unmarked Unmodified views outside compared rows,
  so B is better when a measurement finds many of them, for example after a
  change inside a shared `<mokly-ignore>` region. C protects best, but its
  value depends on the measurement of
  [snapshot-resource-copies.md](./snapshot-resource-copies.md).
- **Action:** ask the user, because D changes the before side rule of
  `docs/protocol/mokly-comparison-serving.md`, and no recorded decision
  covers the skip of a snapshot whose bytes differ. D also changes the memory
  rule of `docs/protocol/mokly-export.md` when it holds the bytes of such a
  snapshot.
