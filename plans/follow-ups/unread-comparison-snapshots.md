# Builds write snapshots that no reader opens

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 2 of the closed "Index and Ownership
  File Sizes" workspace, the proposed fifth decision and an outside-scope
  note of the closed "dedup 4" workspace, all of 2026-10-27. Updated on
  2026-12-02, when the branch `calummoore/comparison-copies-by-reference-nvrk`
  removed the after snapshots and the repeated before snapshots.
- **Location:** `crates/mokly-static/src/comparison_files.rs:30-82`
  (`write_before`) and `:98-106` (the page and Markdown document case of
  `same_document`), `crates/mokly-static/src/comparison_embeds.rs:13`
  (`EmbeddedDocuments`), `crates/mokly-compare/src/projection_context.rs:87-100`
  (`eligible`), `crates/mokly-static/src/comparison_deferred.rs:21-81`
  (`DeferredDocuments`), `docs/protocol/mokly-comparison-serving.md:62-87`
  (Before Side Of A Build), `docs/protocol/mokly-changes-serving.md:50-53`,
  and `docs/protocol/mokly-export.md:134-137`.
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
  - **Compared view:** a view whose comparison a reader can open, under the
    screen controls of `docs/protocol/mokly-changes-controls.md:16-28`.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page. The build writes no
    before snapshot of its document unless another before document embeds
    it. The marker stays in both cases, under
    `docs/protocol/mokly-shell-delivery.md:153-155`.
- **Background:**
  - A build writes no after snapshot. Under
    `docs/protocol/mokly-comparison-serving.md:62-87`, `write_before` skips
    two kinds of before snapshot:
    - The snapshot of a marked view.
    - The snapshot of a current page or Markdown document whose entry has the
      same path on both sides, and whose before bytes equal its current page
      without the frame probe parts.
  - A skipped snapshot stays when a before document embeds it through
    `iframe[src]`, `object[data]`, or `embed[src]`, also inside a `srcdoc`
    document. It also stays when a removed entry's preview reads it. Every
    other before snapshot stays, such as the snapshots of changed documents
    and of moved, case-renamed, and removed entries.
  - The build also writes every before resource and the viewer's two faces.
  - A compared view is one of these:
    - A Changed view.
    - A Removed view of a component.
    - An Unmodified view whose usage holds a changed component that the entry
      detail's `relatedComponents` names. The detail must mark the entry
      comparison-eligible.
  - While several views show, one compared view makes the whole comparison
    compare.
  - The viewer reads a before snapshot only for a compared view and for the
    previous version of a removed entry. A nested frame of a before document
    reads the document that it embeds. The before pane of a marked view
    reads the current document, but its resources resolve on the before
    side.
  - Pages and Markdown documents have no comparison pane.
    `docs/protocol/mokly-removed-previews.md:91-92` says that they have no
    comparison record. So only a nested frame or a removed preview reads the
    before snapshot of a page or a Markdown document.
  - On 2026-12-02, the branch at `2b3abade3` built `examples/basic`:
    - With the base equal to `HEAD`, no view changed and no entry was
      removed. The generation held 56 files of 418,245 bytes: 54 before
      resources and the two faces. No reader opens any of them. They were
      4.3% of the 1,297 output files and 1.1% of its 38,890,134 bytes.
    - With three small changes on that base, the generation held 20 before
      snapshots. All 20 belong to compared views: 12 Changed views, and 8
      Unmodified views that use the changed component
      `example/components/workspace-panel`.
    - With the older base `551d378db`, the generation held 544 before
      snapshots of 14,159,303 bytes. 394 belong to removed entries, and 148
      to Changed views. The other 2, of 48,577 bytes, are the before
      snapshots of 2 current Markdown documents that no before document
      embeds. No reader opens them. The whole output was 2,160 files and
      103,292,200 bytes.
  - Serve captures only the entry that a reviewer selects, so Serve has no
    such waste. Its selected generations already miss embedded documents,
    as [embedded-document-closures.md](./embedded-document-closures.md) says.
  - The cloud receiver accepts a generation without a before snapshot for
    each view. It checks only that comparison files sit under the generation
    root, in `crates/mkc-mokly-contract/src/bundle_validation.rs:104-141`.
    That check also passes when no file sits under the root.
- **Problem:** A build with Changes still writes before files that no reader
  opens. When no view is compared and no entry is removed, it writes every
  before resource and the two faces. It also writes the before snapshot of
  each current page or Markdown document whose bytes differ, also when
  nothing embeds it.
- **Impact if no action:** In the example, unread files are 1.1% of the
  output bytes and 4.3% of its files when no view changed. A catalogue with
  large images or many changed Markdown documents writes more of them, and
  it reaches the 60,000-file upload limit of
  `docs/protocol/mokly-upload-validation.md:52` sooner.
- **Root question:** Which before files must a build write so that every
  comparison and previous version that a host can open still loads?
- **Options:**
  - **A.** Change nothing. A deployment that needs no Changes builds with
    `--no-changes`, which writes no generation. Effort: Small.
  - **B.** Write a before snapshot only for a compared view, a removed entry,
    or an embedded document. Keep every before resource. The writer needs
    the viewer's comparison rule, `relatedComponents` included. Update the
    before side rule of `docs/protocol/mokly-comparison-serving.md`. In the
    example it removes the same 2 files as D, because no view outside a
    comparison has different bytes. Like D, it must hold each skipped
    document until the embed scan ends. Effort: Medium (estimate).
  - **C.** Do B. Also write a before resource or a face only when a kept
    document reaches it. The current document of a marked compared view
    counts as kept. With no compared view and no removed entry, the
    generation holds no file. Also update
    `docs/protocol/mokly-changes-serving.md:50-53`. The writer needs the
    closure of each kept document. A missing resource shows a before pane
    without its stylesheet, so a reader can see a change that does not
    exist. Effort: Large (estimate).
  - **D.** Write the before snapshot of a current page or Markdown document
    only when a before document embeds it, whatever its bytes. Keep the
    other rules.
    - The embed scan is complete only after the last before document. So the
      writer must hold every page and Markdown before document, also one
      that differs, in `DeferredDocuments` until then: up to 16 MiB in
      memory, and the rest in the private stage.
    - `docs/protocol/mokly-export.md:134-137` allows that hold only for
      before documents that repeat a current document. So D changes that
      memory rule as well as the page and Markdown document case at
      `docs/protocol/mokly-comparison-serving.md:69-71`.
    - The hold keeps its 16 MiB bound, but more bytes can go through the
      private stage. In the example it removes the 2 unread Markdown
      snapshots of the older base. Effort: Small.
- **Left out:**
  - Render the before files on demand, as Serve does. A static host cannot
    render, so a comparison that it serves would fail.
  - Store each unread file once by its content address. Every unread file
    stays in the output, so it fails the goal.
- **Wider fix:** C. Then the generation holds only files that a reader can
  open.
- **Previous examples:**
  - PR #220 stopped `build` from rendering the head five times, another case
    of work that no reader used.
  - The branch `calummoore/comparison-copies-by-reference-nvrk` stopped
    writing the after snapshots and the before snapshots that repeat a
    current page. Before it, on 2026-11-01, the same example with the base
    equal to `HEAD` wrote 1,262 snapshot files that no reader opened: 44% of
    the output bytes and 53% of its files.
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
- **Recommendation:** D. It removes the before snapshots that no pane can
  read, at the smallest cost, and the writer needs no comparison rule. Its
  hold reuses the bounded `DeferredDocuments`, so the second rule change
  keeps the memory bound. C protects best, but its value depends on the
  measurement of [snapshot-resource-copies.md](./snapshot-resource-copies.md).
- **Action:** ask the user, because D changes the before side rule of
  `docs/protocol/mokly-comparison-serving.md` and the memory rule of
  `docs/protocol/mokly-export.md`, and no recorded decision covers the skip
  of a snapshot whose bytes differ.
