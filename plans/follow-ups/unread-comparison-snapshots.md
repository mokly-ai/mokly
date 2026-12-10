# Compared builds still write unread before files

- **Severity:** Low. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-01, from decision 2 of the closed "Index and Ownership
  File Sizes" workspace, the proposed fifth decision and an outside-scope
  note of the closed "dedup 4" workspace, all of 2026-10-27. Updated on
  2026-12-02, when the branch `calummoore/comparison-copies-by-reference-nvrk`
  removed the after snapshots and the repeated before snapshots. Corrected on
  2026-12-02 after finding 52 of the review of that branch: options B and C
  keep every view of a compared row. Rewritten on 2026-12-03 on the branch
  `calummoore/smaller-json-milestone-9-no-comparison-ib0a`. That branch
  writes no generation file when no row compares and no entry is removed.
  The user's answers of 2026-11-28 and 2026-12-03 decided the rest, so the
  item applies option C. Updated on 2026-12-04 after round 1 of the review
  of pull request #703, findings 3, 202 and 203. Updated on 2026-12-08, when
  that branch merged the view pass of #734.
- **Location:** `crates/mokly-static/src/comparison_output.rs:34-40` (the
  empty case of `Output::append`, which writes no generation file when no
  row compares and no entry is removed), `:83-104` (`has_comparable_row`,
  which reads the row flags) and `:116-124` (`faces`),
  `crates/mokly-static/src/comparison_pass_files.rs:45-72`
  (`BeforeFiles::write`), `:74-95` (`BeforeFiles::close`), `:100-114`
  (`BeforeFiles::close_empty`) and `:126-155` (`mark_equal_views`),
  `crates/mokly-static/src/comparison_files.rs` (`write_resources` and
  `same_document`),
  `crates/mokly-static/src/comparison_embeds.rs:14` (`EmbeddedDocuments`),
  `crates/mokly-static/src/comparison_deferred.rs:12-52`
  (`DeferredDocuments`), `crates/mokly-static/src/stage_writer.rs:199-273`
  (`PendingComparison`), the tests in
  `crates/mokly-static/src/_tests_/comparison/`,
  `tests/helpers/comparison_catalogue.ts`,
  `tests/browser/comparison_modes.spec.ts`, `crates/mokly-static/README.md`,
  `crates/mokly-compare/src/projection_context.rs:87-94`
  (`eligible`), `crates/mokly-compare/src/projection_workspace.rs:94-95` (the
  row flag `workspace.comparisonEligible`),
  `docs/protocol/mokly-comparison-serving.md:67-135` (Before Side Of A
  Build), `docs/protocol/mokly-changes-serving.md:52-57`,
  `docs/protocol/mokly-export.md:140-144`, and "Writes" in
  `docs/protocol/mokly-build-pass.md`.
- **Reason:** On 2026-12-03 the user moved the rest of this decided rule
  out of the smaller catalogue JSON change, into its own change after that
  merge.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that the index's
    `comparisonUrl` names, with the before side of a build with Changes.
  - **Before resource:** a stylesheet, an asset, or a public file that a
    before document reaches, at its relative path under `snapshots/before/`.
  - **Compared row:** the canvas frames of one current screen, component,
    or component variant whose detail flag or index flags say that it
    compares, under "Before Side Of A Build" of
    `docs/protocol/mokly-comparison-serving.md`.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page.
  - **View pass:** the step of a build with Changes that reads, compares,
    and writes each view at its own turn, under
    `docs/protocol/mokly-build-pass.md`.
- **Background:**
  - A comparison generation holds the before side under `snapshots/before/`,
    the viewer's two faces, and the details and previews of removed entries.
    Under the rule of 2026-12-03 below, it can hold no file.
  - The decisions:
    - On 2026-11-28 the user decided that a pull-request build writes
      snapshots only for the documents that a reader can open. The plan text
      of that decision wrote only the resources of the kept documents, and
      it said "Keep the viewer-face copies".
    - On 2026-11-30 the user decided that no build writes an after
      snapshot. #667 built it on 2026-12-02, with the before side rule below.
    - On 2026-12-03 the user chose that the smaller catalogue JSON change
      builds only the case where nothing compares and no entry is removed.
      The rest of the rule of 2026-11-28 stays follow-up work in this item.
  - The rule of 2026-12-03, in
    `docs/protocol/mokly-comparison-serving.md:67-91`: a build writes no file
    into its generation when all of these hold:
    - The index lists no removed entry.
    - No current entry detail has `workspace.comparisonEligible: true`.
    - In the index, no current component record and no view of a current
      screen or component has a ready `comparison` with `eligible: true`.
  - Under that rule, the generation holds no before document, no before
    resource, no copy of a public file, no face, no historical file, and no
    preview. The index still names the generation in `comparisonUrl`, with
    the name that the digest of its empty file list gives. The build still
    sets each `sameDocument` marker. `Output::append` holds this case, at
    `crates/mokly-static/src/comparison_output.rs:34-40`: it calls
    `BeforeFiles::close_empty`, which sets the markers through
    `mark_equal_views` and discards the pending generation that the view
    pass filled, so no file of the view pass reaches the output.
    `has_comparable_row`, at `comparison_output.rs:83-104`, reads the flags.
  - A design call of 2026-12-03 kept `comparisonUrl` for such a generation.
    The viewer decides from `comparisonUrl` whether a build has a
    comparison, at `packages/viewer/src/shell/public_workspace.ts:73` and
    `packages/viewer/src/shell/projection.ts:25`. A null value would change
    what the Changes view shows.
  - A second design call of 2026-12-03 added the index flags to the rule.
    The viewer decides that a row compares from the index flags when they
    cover the shown views, in `packages/viewer/src/shell/view_status.ts:37-71`
    and `packages/viewer/src/shell/public_workspace.ts:164-175` and
    `:192-209`. It reads the detail flag as the fallback when they do not.
    It also reads the detail flag for a row whose Unmodified views use a
    changed component that its detail names, in
    `packages/viewer/src/shell/workspace_views.ts:115-123` and
    `packages/viewer/src/shell/comparison_eligible_frames.ts:52`, `:59-65`,
    and `:133`. In `build` every render reports its usage, so `workspaces`
    in `crates/mokly-model/src/projection_usage.rs:104-114` gives each
    current screen and component detail a workspace. An entry omits its
    workspace until its usage lists are proven, so the rule reads both kinds
    of flag, as the viewer does.
  - In every other build, the build of today writes no after snapshot, and
    it skips only two kinds of before snapshot:
    - The snapshot of a marked view.
    - The snapshot of a current page or Markdown document whose entry has the
      same path on both sides, and whose before bytes equal its current page
      without the script, template, and link attributes that the frame probe
      adds.
  - How a build with Changes writes the before documents in the view pass:
    - `ViewOutput::write` gets both documents of each view from the view
      pass, and it compares their bytes, at
      `crates/mokly-static/src/assembly_pass.rs:85-87`. It reads no document
      again.
    - `BeforeFiles::write` writes each before document whose bytes differ at
      once into the pending generation, at
      `crates/mokly-static/src/comparison_pass_files.rs:68-71`.
    - It saves the bytes of each equal before document in
      `DeferredDocuments`, at lines 65-67. The store keeps up to 16 MiB in
      memory and the rest in `.before-documents` of the private stage, under
      `docs/protocol/mokly-export.md:140-144`.
    - It scans each differing document for embed targets, at lines 55-61. It
      also scans each equal one that holds an `iframe`, `frame`, `object`,
      `embed`, or `base` element.
  - The cost of that hold on a large catalogue:
    - Conductive is the repository `Firna-AI/conductive`, a large Mokly
      catalogue that the team uses to measure build time.
    - On its pull request #709, all 6,868 before documents equal their
      current pages. A build of #709 with the view pass, before #734
      merged, wrote no before document.
    - So the view pass holds the bytes of all 6,868 documents. It keeps
      16 MiB of them in memory, spills the rest, and writes none of them.
    - Nobody measured those bytes.
  - What the closing work writes after the view pass, in this order, in a
    build that keeps its generation:
    - It projects the current details, with their row flags, at
      `crates/mokly-static/src/assembly.rs:236-241`.
    - `Output::append`, called at `assembly.rs:242-250`, projects the removed
      details.
    - `BeforeFiles::close`, called at `comparison_output.rs:54`, copies the
      before resources and the public files with `write_resources`, at
      `crates/mokly-static/src/comparison_pass_files.rs:92`, and then it
      writes the held documents that the embed scan requires, at line 93.
    - `Output::append` then writes the faces, the removed previews, and the
      removed details, and it finishes the generation.
  - A skipped snapshot stays when a before document or a copied public file
    loads it in a nested frame at any depth, as a browser reads that file:
    the `srcdoc` document, or else the `src`, of an HTML `iframe`, the `src`
    of a `frame` or an `embed`, or the `data` of an `object`. The embed scan,
    `EmbeddedDocuments` in `crates/mokly-static/src/comparison_embeds.rs`,
    finds these documents. It also stays when a removed entry's preview
    reads it. The build keeps every before snapshot when it cannot resolve a
    local embed address or `<base href>`, or when an address under
    `mokly-generated/` names no planned document and no generated resource.
    `EmbeddedDocuments::check_resources`, at
    `crates/mokly-static/src/comparison_embeds.rs:40-45`, finds the second
    case, under `docs/protocol/mokly-comparison-serving.md:116-118`.
    Every other before snapshot stays, such as the snapshots of changed
    documents and of moved, case-renamed, and removed entries. The marker of
    a marked view stays whether its snapshot stays or not, under the
    [same document rule](../../docs/protocol/mokly-entry-details.md#same-document).
  - In such a build, the build also writes every before resource and every
    copy of a public file, and the viewer's two faces.
  - A reader check of 2026-12-03 found these readers of generation files,
    and no other:
    - The before pane of a row that compares, with the stylesheets, assets,
      faces, and nested frames that its document loads.
    - The historical file and the preview of a removed entry, with what the
      preview loads.
  - The same check found that the viewer of a static build, of Mokly Cloud,
    or of an embedding host resolves the generation root without a request. A current page, Markdown document, or use case opens
    no before file. Moved and case-renamed entries, Storybook entries, and
    Mokly Cloud's check, screens API, and catalogue server open none outside
    the two cases above.
  - Only the own stylesheet of a Markdown document names the viewer's faces,
    under `docs/protocol/mokly-public-closure.md:79-91`. So a reader opens a
    face of the generation only through a before snapshot of a Markdown
    document. Option C keeps both faces in each generation that holds a file
    all the same, as the plan text of 2026-11-28 did and as
    `docs/protocol/mokly-public-closure.md:134-145` requires.
  - An eligible view is one of these:
    - A Changed view.
    - A Removed view of a component.
    - An Unmodified view whose usage holds a changed component that the entry
      detail's `relatedComponents` names. The detail must mark the entry
      comparison-eligible.
  - One eligible shown view makes the whole row compare, under
    `docs/protocol/mokly-changes-controls.md:18-30`.
  - The viewer compares a whole row. In a compared row, it requests the before
    document of every shown view that was not added, also of an Unmodified
    view, in `packages/viewer/src/shell/comparison_eligible_frames.ts:162` and
    `packages/viewer/src/shell/comparison_selection.ts:89-98`. It loads the
    pane documents of a row with one `Promise.all`, in
    `packages/viewer/src/shell/comparison_documents.ts:129-133`. So one
    missing file fails the comparison of the whole row.
  - The before pane of a marked view reads the current document, but its
    resources resolve on the before side.
  - An Unmodified view carries no marker when its before bytes differ from
    its current page. An `ignored-only` view differs only inside paired
    `<mokly-ignore>` regions, under
    `docs/protocol/mokly-changes-serving.md:145-148`. The comparison material
    also ignores attribute order and collapses whitespace, in
    `crates/mokly-compare/src/material.rs:153` and `:158-169`. In a compared row,
    such a view needs its before snapshot. Outside a compared row, no reader
    opens it. An example outside a compared row is the `ignored-only` views of
    the screens that share a `<mokly-ignore>` region whose content changed.
  - Each screen and component detail publishes a row flag. `workspace.comparisonEligible` is
    true when a view that the entry's frames show is eligible, or when a changed component affects the entry in a view that is not Added. The flag rule at `docs/protocol/mokly-changes-controls.md:32-56`, which
    `docs/protocol/mokly-entry-details.md:121-127` links, limits the second part to the shown views, under the status line at `:3`. The closing work sets it
    on each current detail, at `crates/mokly-static/src/assembly.rs:236-241`
    and `crates/mokly-compare/src/projection_workspace.rs:94-95`. That
    happens after the view pass wrote each differing before document, and
    before `Output::append`. It is true for a current component with a Changed
    Desktop view, for a screen with a Changed view, and for an entry that uses
    a changed component in a view that is not Added. In each build of `examples/basic` on
    2026-12-02, all 220 current screen and component details carried
    `workspace`.
  - Pages and Markdown documents have no comparison pane.
    `docs/protocol/mokly-removed-previews.md:96-97` says that they have no
    comparison record, the record of a compared view. Each of them still has
    a `DocumentComparison`, the classified view metadata of
    `crates/mokly-compare/src/comparison_types.rs:31-48`. Its fact
    `same_document` says that both sides hold the route with the same bytes.
    So only a nested frame or a removed preview reads the before snapshot of
    a page or a Markdown document.
  - On 2026-12-02, the branch of #667, which merged as `deb0bcc13`, built
    `examples/basic`:
    - With the base equal to `HEAD`, no view changed and no entry was
      removed. The generation held 56 files of 418,245 bytes: 54 before
      resources and the two faces. They were 4.3% of the 1,297 output files
      and 1.1% of its 38,890,134 bytes. Since the rule of 2026-12-03, such a
      build writes no generation file.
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
  - On Conductive's pull request #709, where no view compares, the
    generation held 638 files and no before document after #667. The rule of
    2026-12-03 removes all 638.
  - On 2026-10-27, 19 of 32 entries in the browser comparison fixture were
    comparable. Writing only comparable entries saved 30,464 bytes in that
    run. `tests/helpers/comparison_catalogue.ts` writes the fixture.
  - B, C, and D can change the generation of the contract fixture
    `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`. It holds 12 before
    documents, one generated stylesheet, and both faces. So the change runs
    `cargo xtask mokly-fixtures` and commits its output, as the commands of
    `AGENTS.md` say.
  - Serve captures only the entry that a reviewer selects, so Serve has no
    such waste. Its selected generations already miss embedded documents,
    as [embedded-document-closures.md](./embedded-document-closures.md) says.
  - The cloud receiver accepts a generation without a before snapshot for
    each view. It checks only that comparison files sit under the generation
    root, in `crates/mkc-mokly-contract/src/bundle_validation.rs:104-141`.
    That check also passes when no file sits under the root, which each
    build where nothing compares now uploads. On 2026-10-27, Mokly Cloud
    rejected uploads with missing compared documents. On 2026-11-03, commit
    `908484d2` of `mokly-ai/mokly-cloud` removed the receiver's
    `review.json` reader. The receiver reads Changes from the index. The
    [earlier cloud item](https://github.com/mokly-ai/mokly/blob/be242a628db21c24212b105c5a1f7277de2e8a29/plans/follow-ups/cloud-without-review-json.md?plain=1)
    tracked that work.
- **Problem:** A build with a comparable or removed entry writes every before
  resource and public file copy, also when no reader opens it. It also
  writes the before snapshots of pages and Markdown documents that nothing
  embeds, and of unmarked Unmodified views outside a compared row. In the
  build of `examples/basic` with the older base `551d378db`, 2 such
  snapshots, of 48,577 bytes, belong to Markdown documents that no reader
  opens.
- **Impact if no action:** In the example, the build with the older base
  writes 2 unread Markdown snapshots of 48,577 bytes, and unread before
  resources. A catalogue with large images, many changed Markdown
  documents, or many `ignored-only` views writes more of them, and it
  reaches the 60,000-file upload limit of
  `docs/protocol/mokly-upload-validation.md:52` sooner.
- **Root question:** Which before files must a build write so that every
  comparison and previous version that a host can open still loads?
- **Options:**
  - **A.** Change nothing in the build. A deployment that needs no Changes builds with
    `--no-changes`, which writes no generation. A build where no row compares
    and no entry is removed already writes no generation file. The before
    side rule of `docs/protocol/mokly-comparison-serving.md`, which states
    C, then changes back to the build of today. Effort: Small.
  - **B.** Write the before snapshot of a view only when the view is not
    marked and not added, and its row compares. A row compares when its
    entry detail sets `workspace.comparisonEligible`, or when the index
    marks its component record or one of its views with a ready
    `comparison` with `eligible: true`. These are the flags of the rule of
    2026-12-03. Also write every before snapshot of a removed entry, and
    each document that a before document or a copied public file embeds.
    Write the before snapshot of a page or a Markdown document only in those
    two cases, as D does. Keep every before resource. Keep the scan fallback
    that retains all before documents.
    - Keep every before snapshot of a moved or case-renamed entry, as today,
      under `docs/protocol/mokly-comparison-serving.md:123-125`.
      `mark_equal_views`, which `BeforeFiles::close` calls, finds the current
      detail of a view by the before path, at
      `crates/mokly-static/src/comparison_pass_files.rs:140-149`. A
      moved or case-renamed entry has no detail at that path whose `before`
      path is that path, which `same_document` in
      `crates/mokly-static/src/comparison_files.rs` already tests. For a page
      or a Markdown document, `same_document` tests that a current entry with
      the same path and kind owns the same route. B applies its rules only to
      an entry that passes these tests, and it keeps every snapshot of each
      other entry.
    - The writer reads the row flags that the build already sets, so it needs
      no copy of the viewer's comparison rule. A rare component consumer whose
      detail flag is true only through a changed component in its Mobile view
      keeps a few extra snapshots, as `shown-view-rule-has-two-copies.md` says.
    - The view pass keeps writing each differing before document into the
      pending generation at its view's turn. The closing work sets the row
      flags after the view pass, so `BeforeFiles::close` decides there. It
      removes the staged before documents that no reader opens before
      `PendingComparison::finish` names the generation. The pending
      generation is part of the private stage, so a removed document never
      reaches the output. `BeforeFiles::close_empty` already does the
      extreme case: it discards the whole pending generation.
    - `PendingComparison` records each written file in its inventory, and
      `finish` names the generation from that inventory. It has no removal
      of a written file yet, so B adds one that removes the file and its
      entry.
    - So B holds no bytes beyond the hold rule of
      `docs/protocol/mokly-export.md:140-144`, and it renders nothing again.
      The before side rule of `docs/protocol/mokly-comparison-serving.md`
      states C, so B changes its nested-frame bullet and its resource
      paragraph back to the build of today.
    - Test it with a screen whose mobile view is Changed by a mobile-only
      style rule and whose desktop view is `ignored-only`. In the Overlay
      compare mode with both viewports, both panes of both views load, and no
      request fails. A
      writer that keeps only the snapshots of eligible views fails this test.
      Add the screen to the browser comparison fixture that
      `tests/helpers/comparison_catalogue.ts` writes. Test it in
      `tests/browser/comparison_modes.spec.ts`, or in another spec that opens
      the Overlay compare mode.
    - In the example it removes the same 2 files as D, because no unmarked
      view outside a compared row differs there. Effort: Medium (estimate),
      because the writes of the view pass stay as they are, and B adds one
      removal step to the closing work, with its test and the browser
      fixture.
  - **C.** Do B, with its test. Also write a before resource or a copy of a
    public file only when a kept document reaches it.
    - Keep both viewer faces in each generation that holds a file. The plan
      text of the decision of 2026-11-28 kept the viewer-face copies, and
      `docs/protocol/mokly-public-closure.md:134-145` requires both copies in
      a generation with files.
    - A kept document is a before snapshot that the generation keeps. The
      current document of each marked view of a compared row also counts as
      kept, because its before pane resolves its resources on the before
      side.
    - Find the kept documents, their nested frames, and their resources in
      one walk, so that the embed scan and the resource closure read each
      file once. A copied public file that embeds a document joins the walk
      only when a kept document reaches it.
    - Today `write_resources` copies every route of `resource_routes` and
      every file of `public_files`. `closure` gives the authored files of one
      document. All three are methods of `RenderGeneration`, at
      `crates/mokly-graph/src/types.rs:251`, `:267`, and `:245`.
    - No call gives the generated stylesheets and assets of one document.
      `Closure.files` holds repository-relative authored files and never
      generated route names, at `crates/mokly-graph/src/closure.rs:44-45`.
      `DocumentPlan.stylesheets`, at `crates/mokly-graph/src/types.rs:49-50`,
      lists the stylesheet addresses of one document. So the walk reads the
      generated stylesheets of a kept document, with
      `resource_bytes::generated` as `write_resources` does at
      `crates/mokly-static/src/comparison_files.rs:36-37`, and the addresses
      in them, with `mokly_css::syntax::references` at
      `crates/mokly-css/src/syntax.rs:30`.
    - The rule of 2026-12-03 applies first. When it leaves the generation
      empty, no retention exception adds a file: not the rule that keeps
      every snapshot of a moved or case-renamed entry, not the embed
      retention, and no other. The general rule of C applies only to a
      generation that holds a file. Keep `comparisonUrl` naming the
      generation also when it holds no file.
    - Both output paths set the `sameDocument` markers through one helper,
      `mark_equal_views` at
      `crates/mokly-static/src/comparison_pass_files.rs:126-155`, which
      `BeforeFiles::close` calls at line 89 and `BeforeFiles::close_empty`
      at line 106. It reads the facts of `DocumentFacts` and
      `same_document`. So the one marker pass that C needs is already
      built. C keeps `close_empty` and `mark_equal_views`, and it rewrites
      `BeforeFiles::close` around the marker that the helper sets. One test
      table covers the marker rule of both paths.
    - Like B, C removes each staged before document that no reader opens in
      the closing work, before it names the generation. For the resource
      narrowing, the closing work needs the resources that each kept
      document reaches. It can read the staged bytes of each kept document
      back from the stage, as `DeferredDocuments::write_embedded` already
      reads spilled documents. Or the view pass can record the resource
      references of each document as compact facts at its turn, as the
      decision under "Writes" in `docs/protocol/mokly-build-pass.md` allows:
      the view pass "keeps only the facts that the closing work needs". In
      both cases C holds no bytes beyond the hold rule of
      `docs/protocol/mokly-export.md:140-144`, and it renders nothing again.
    - "Before Side Of A Build" in
      `docs/protocol/mokly-comparison-serving.md` already states C, at lines
      93-135, after its rule of no file. C makes the build meet that rule. In the
      status lines of `docs/protocol/mokly-comparison-serving.md`,
      `docs/protocol/mokly-changes-serving.md`,
      `docs/protocol/mokly-export-delivery.md`, and
      `crates/mokly-static/README.md`, remove the part that links
      this item. Remove a line that then holds nothing else. Keep each part
      that links another item.
    - `docs/protocol/mokly-changes-serving.md:52-57` and "Writes" in
      `docs/protocol/mokly-build-pass.md` defer to the before side rule, so
      they stay true. `crates/mokly-static/README.md` links that rule for the
      before resources, and its status line links this item. C updates its sentences on the omitted and embedded
      before documents with the code. The face sentence of that README and
      the `FONT_FACES` comment at `crates/mokly-model/src/namespace.rs:7-10`
      stay true, because C keeps both faces.
    - These tests in `crates/mokly-static/src/_tests_/comparison/` pin
      today's rule and change with C:
      - `an_eligible_index_view_keeps_the_before_generation_without_workspace_usage`
        and
        `an_affected_workspace_keeps_the_before_generation_without_index_eligibility`
        in `no_files_tests.rs`. Through `assert_retained_generation`, both
        expect the stylesheet `theme.css` and the public file `image.svg`,
        and no kept document of their fixture reaches either one.
      - `static_generation_keeps_only_different_or_required_before_documents`
        in `marker_tests.rs`. It lists the exact generation files of today's
        rule. No row of its fixture compares, because its details carry no
        workspace and its index has no ready comparison, so C keeps fewer
        snapshots and public files.
      - The six tests of `embed_tests.rs`. They run the comparison writer with no
        compared row and no removed entry, and expect the documents that
        copied public files embed. Under C, no kept document reaches those
        files.
      - The two tests of `capture_tests.rs`. They run the comparison writer
        with no compared row and no removed entry. One checks the
        cancellation before each read of a generated stylesheet and a public
        file, and one expects a failure when such a file is missing. Under C,
        no kept document reaches those files.
      - `marker_follows_the_route_of_the_omitted_snapshot` in
        `marker_route_tests.rs`. It reads the markers after the comparison
        writer runs, so it moves to the one marker pass.
      - `the_pass_restores_only_equal_documents_reached_from_the_closed_embed_scan`
        in `pass_files_tests.rs:19`. It expects `frame.html` and the restored
        `home/index.html` with no compared row. Under C, no kept document
        embeds them.
    - Add one case to
      `ready_build_writes_no_comparison_files_when_no_row_compares` in
      `no_files_tests.rs`. In its fixture, a page changes only its letter
      case, from `Guide` to `guide`, and nothing compares. The test asserts
      no generation file and no before read. A case-only rename keeps the
      identity of its entry and makes no move record, under
      `docs/protocol/mokly-moves.md:14-15` and
      `crates/mokly-compare/src/move_candidates.rs:46-56`.
    - A declared move is a case of its own, because it makes a move record.
      `ready_build_writes_no_comparison_files_when_no_row_compares` already
      covers it, through `assert_declared_page_move_leaves_generation_empty`
      in `no_files_tests.rs`: the page `guide` moves to `handbook` by a
      declared move, nothing compares, and nothing is removed. The build
      writes no generation file and reads no before document. C keeps that
      case passing.
    - `tests/browser/static_unchanged_baseline.spec.ts` does not change,
      because C keeps the case with no file.
    - A missing resource shows a before pane without its stylesheet, so a
      reader can see a change that does not exist. Test that each pane of a
      compared row and each removed preview loads every resource that it
      requests. Effort: Large (estimate). The removal step is small, but C
      also adds the walk of the generated stylesheets of each kept document
      and of the addresses in them, rewrites `BeforeFiles::close` around the
      marker, and changes the 13 pinned tests above.
  - **D.** Write the before snapshot of a current page or Markdown document
    only when a before document or a copied public file embeds it, whatever
    its bytes. Keep the other rules.
    - The embed scan is complete after the last copied public file and the
      generated resource check, the call of
      `EmbeddedDocuments::check_resources` in `write_resources`. The view
      pass keeps writing each differing page and Markdown before document at
      its turn. After the embed scan, the closing work removes each such
      staged document that nothing embeds and no removed preview reads,
      before it names the generation, with the removal step of B. Keep the
      fallback that retains all before documents.
    - So D holds no bytes beyond the hold rule of
      `docs/protocol/mokly-export.md:140-144`, and it renders nothing again.
      It builds only the page and Markdown document case of C, at
      `docs/protocol/mokly-comparison-serving.md:106-107`. The rest of the
      before side rule then changes back to the build of today.
    - In the example it removes the 2 unread Markdown snapshots of the older
      base. It keeps the unread snapshots of unmarked Unmodified views outside
      compared rows. Effort: Small.
- **Left out:**
  - Hold the bytes of each differing before document until the closing work
    decides, or render it again after the view pass. A hold keeps the bytes,
    because commit `ddb4bd310` of #734 deleted `DeferredDocuments::defer`,
    which held a document by its route only. Commit `90509eac9` of #671 had
    added it. It breaks
    the hold rule of `docs/protocol/mokly-export.md:140-144`, which allows
    only before documents that repeat a current document, and the write
    rule under "Writes" in `docs/protocol/mokly-build-pass.md`. A render
    again needs a base read after the view pass, which a decision of that
    section rejects, because it renders views again. The removal of staged
    files in the closing work needs neither.
  - Render the before files on demand, as Serve does. A static host cannot
    render, so a comparison that it serves would fail.
  - Store each unread file once by its content address. Every unread file
    stays in the output, so it fails the goal.
  - Write only the snapshots of eligible views, and hide the other views of
    a compared row. It removes a comparison that users see now.
  - Let the viewer read the current document when a before snapshot is
    missing. `docs/protocol/mokly-entry-details.md:103-105` rejects that
    fallback, because a host that answers 403 or serves a fallback page then
    breaks the comparison.
- **Wider fix:** C. In each generation that holds a file, it removes the
  before resources and public file copies that no kept document reaches. It
  also removes the before snapshots of pages and Markdown documents that
  nothing embeds and no removed preview reads, and of unmarked Unmodified
  views outside a compared row. It keeps both faces and every before
  snapshot of a moved or case-renamed entry.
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
  - The branch `calummoore/smaller-json-milestone-9-no-comparison-ib0a`
    stopped writing generation files in a build where no row compares and
    no entry is removed, on 2026-12-03.
- **Related:**
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): the
    copies of before resources that a reader does open and that equal their
    current files. C here removes the before resources that no kept document
    reaches, so that measurement counts fewer copies after C. Run it after C,
    or count only the resources that a kept document reaches. Neither item
    waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): every
    option here keeps embedded documents through the writer's own scan in
    `crates/mokly-static/src/comparison_embeds.rs`. Its option C gives one
    list of what a pane loads, which B and C here can use.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same copy loop, `write_resources` in
    `crates/mokly-static/src/comparison_files.rs`, which copies fewer files
    when the build writes fewer.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    same loader, `packages/viewer/src/shell/comparison_documents.ts:129-133`,
    where one missing pane document fails the whole row. That item decides
    how a pinned pane stays in one deployment. Neither item waits for the
    other.
  - [css-evidence-skips-frame-documents.md](./css-evidence-skips-frame-documents.md):
    since commit `90509eac9` of #671, the static embed scan in
    `crates/mokly-static/src/comparison_embeds.rs`, which every option here
    keeps, reads the shared element list `source_attribute` in
    `crates/mokly-html/src/embeds.rs`. Option C there builds on the shared
    list to select the active source for CSS evidence and the static scan.
    Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    options B, C, and D here each change the generation layout, and C also
    omits the before resources that no kept document reaches. If the user
    chooses option B there,
    each option here must keep earlier viewers correct or make them fail
    clearly. Neither item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): its
    recommended option C keeps `DeferredDocuments` and spills into one
    unnamed scratch file. Options B, C, and D here hold no more documents
    than today, because they remove staged files in the closing work. C can
    also read kept documents back from the stage. Its option
    E removes the byte hold of `DeferredDocuments`, which every option here
    keeps for the equal before documents. Neither item waits for the other.
  - [detail-view-match-copies.md](./detail-view-match-copies.md): options B
    and D here change `same_document`, which held a seventh copy of the view
    match rule until 2026-12-02 and now finds the marked view by its route.
    Option B here also keys its snapshot rule to the `sameDocument` marker
    that this route match sets. A change here keeps that match. Neither item
    waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): every
    option here keeps the scan fallback that keeps every before snapshot.
    Its option B narrows that fallback for an unresolvable `<base href>`.
    Neither item waits for the other.
  - [mixed-case-public-html.md](./mixed-case-public-html.md): the closure
    walk that C here joins with the embed scan reads only lowercase `.html`
    and `.htm` files as HTML, and it decodes UTF-16 HTML as UTF-8. The embed
    scan reads those files today. So C must keep the scan for them, or wait
    for the fix of that item, as the one-list option of
    [embedded-document-closures.md](./embedded-document-closures.md) does.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    it checks on Mokly Cloud that the before pane of a marked view loads its
    stylesheets from `snapshots/before/`, and that removed previews load.
    C changes which of those files the generation holds, so that check
    covers C too. Neither item waits for the other.
  - [removed-variant-reused-path-affected.md](./removed-variant-reused-path-affected.md):
    it changes `can_compare` and `comparison_kind` of
    `crates/mokly-compare/src/projection_context.rs`, which read the facts of
    an entry by path alone. `eligible` uses `can_compare` to set the row flag
    `workspace.comparisonEligible`, which B and C here read. A wrong flag
    makes B and C keep or drop the wrong before snapshots. Neither item
    waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: the same code.
    Its option B passes the comparison's equality fact to `BeforeFiles::write`
    and stores it with each deferred document, and it removes the
    `equal_bytes` parameter of `comparison_files::same_document`, which B and
    D here change. A branch that does one should check the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md):
    the same flags. The rule of this item counts the compared rows by the
    index and detail flags. Since 2026-12-09 those flags are true only when a
    reader can select the comparison, except in the two affected cases that
    that item fixes with one shared rule. Neither item waits for the other.
  - [empty-generation-publish-unchecked.md](./empty-generation-publish-unchecked.md):
    the same contract fixture,
    `crates/mkc-mokly-contract/fixtures/dogfood.tar.gz`, which both items
    regenerate. Neither item waits for the other.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): a weak link, the same file at other lines. Its option C makes the fields of `Artifact` and `Prepared` private, so a field read in this file becomes an accessor call. Neither item waits for the other.
  - [comparison-generation-name-rule.md](./comparison-generation-name-rule.md):
    the same code. `PendingComparison::finish`, at
    `crates/mokly-static/src/stage_writer.rs:250-273`, names the generation
    from the digest of its file list. B and C here add a file removal to
    that list, so the name follows the removals. That item corrects the
    pages that state how a generation is named. Neither item waits for the
    other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same code. Its option B computes the input changes in the view
    comparison, so it changes the usage save of `BeforeFiles::write`, at
    `crates/mokly-static/src/comparison_pass_files.rs:62-64`, and the
    removed details of `Output::append`, at
    `crates/mokly-static/src/comparison_output.rs:44-53`. B and C here
    change the same writer and its close. The change that lands second
    adapts. Neither item waits for the other.
  - [decisions-with-several-rejected-alternatives.md](./decisions-with-several-rejected-alternatives.md): a weak link, the same lines. A rewrite of the decision at `docs/protocol/mokly-build-pass.md:173` under option A there moves the lines that this item cites. Neither item waits for the other.
  - [affected-view-check-has-two-copies.md](./affected-view-check-has-two-copies.md): a weak link, the same rule. Its option A moves the two copies of `affectedViewShown`, which the calls at `packages/viewer/src/shell/workspace_views.ts:115-123` and `packages/viewer/src/shell/comparison_eligible_frames.ts:133` reach, to one shared function. The calls and the rule that this item cites stay the same. Neither item waits for the other.
  - [enclosing-component-rows-borrow-other-uses.md](./enclosing-component-rows-borrow-other-uses.md): a weak link. The rule of an eligible Unmodified view, at lines 193-195 here, reads `relatedComponents`. Options B, C and D there limit that list to the entry's own uses. The rule also needs the usage of the view itself to hold the changed component, so neither item waits for the other.
- **Recommendation:** C. It removes each before file that no reader opens
  and keeps both faces, as the user decided on 2026-11-28.
- **Action:** fix after merge, apply C, because the user decided the rule
  of C on 2026-11-28 and moved its rest out of the smaller catalogue JSON
  change on 2026-12-03, and since the view pass of #734 the closing work can
  build it by removing staged files, with no change to the hold rule of
  `docs/protocol/mokly-export.md` or the write rule of
  `docs/protocol/mokly-build-pass.md`.
- **Done when:** The build meets "Before Side Of A Build" in
  `docs/protocol/mokly-comparison-serving.md`, which states C. Its rule of
  no file applies first: no rename retention, embed retention, or other
  retention exception adds a file to a generation that the rule of
  2026-12-03 leaves empty. In the status lines of
  `docs/protocol/mokly-comparison-serving.md`,
  `docs/protocol/mokly-changes-serving.md`,
  `docs/protocol/mokly-export-delivery.md`, and `crates/mokly-static/README.md`,
  the change removes the part that
  links this item, the unread snapshots item. It removes a line that then
  holds nothing else, and it keeps each part that links another item.
