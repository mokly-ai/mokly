# Comparison copies by reference

Status: Active. On branch `calummoore/comparison-copies-by-reference-nvrk`, no
pull request yet. The pull request that completes the work deletes this plan,
as the `plans` skill says.

A build with Changes writes one comparison generation under
`mokly-viewer/diffs/generations/{generation}/`. Today it holds a before copy
and an after copy of every rendered document, generated stylesheet, generated
asset, and public file, under `snapshots/before/` and `snapshots/after/`. The
after copy of a document is its current page under `static/mokly-generated/`
without the three frame probe parts that the build adds: the probe script tag,
the inert probe template, and the probe link attributes. When a document did
not change, its before copy has the same bytes too. So most of the generation
repeats pages that the same build already writes. Mokly Cloud stores equal
bytes once per project, but an after copy differs from its current page by the
probe parts, so the cloud stores each view at least twice.

User decision (2026-11-30): Cal chose option B of the decision "How the build
stops repeating pages" in the workspace "json data views" (W-440, branch
`calummoore/json-data-views-mm0d`): "Write comparison copies by reference. The
'after' side reads the current page, and an unchanged view gets no 'before'
copy. Serve keeps its copies in memory, so Serve does not change." The
approaches that Cal did not choose, with their reasons:

- A. Change nothing, because gzip and the cloud's content-addressed storage
  already remove some repeats. The output, the disk, the file count, and the
  cloud storage still keep each copy.
- C. B, and also write the repeated inline style blocks as shared style files.
  This can follow as a separate change.
- D. C, and also store repeated component markup once. It needs a JSON page
  format, which Cal has not chosen.
- Left out: compress the upload as one stream. The output, the storage, and
  each page keep every repeat.
- Left out: assemble pages from shared parts in the cloud's edge worker. The
  static build still writes full pages.

Earlier user decision (2026-10-27): option A of the content duplication
investigation in the workspace "Hash-Based Content Caching". Write a before
file only when its bytes differ from the after file at the same path. When the
before file is absent, the viewer reads the after file. The follow-up
[skip-equal-before-snapshots.md](https://github.com/mokly-ai/mokly/blob/41d89192cbf74259bcb65d75c682abc7b18e7e48/plans/follow-ups/skip-equal-before-snapshots.md?plain=1)
records it with five open decisions. This plan applies that rule as the
meaning of "unchanged view", and its design calls and decisions settle those
five questions. So Milestone 6 deletes that item.

The plan covers the static build's generation, one entry detail marker, the
viewer's pane addresses in pinned delivery, the protocol docs, and the cloud
docs, readers, and contract fixtures. Serve's live comparison delivery does
not change. The shell's screens and copy do not change, so the plan has no
mockup or UI milestone. Shared style files and a JSON page format are other
options of Cal's decision, and this plan adds neither. Evidence lives under
`.context/comparison-copies-by-reference/`.

Contract owners:

- [Comparison serving](../docs/protocol/mokly-comparison-serving.md),
  [Changes serving](../docs/protocol/mokly-changes-serving.md),
  [export](../docs/protocol/mokly-export.md), and
  [static delivery](../docs/protocol/mokly-export-delivery.md).
- [Artifact paths](../docs/protocol/mokly-artifact-paths.md),
  [comparison panes](../docs/protocol/mokly-comparison-panes.md),
  [removed previews](../docs/protocol/mokly-removed-previews.md), and
  [frame probe](../docs/protocol/mokly-frame-probe.md).
- [Shell delivery](../docs/protocol/mokly-shell-delivery.md),
  [catalogue serialization](../docs/protocol/mokly-catalogue-serialization.md),
  [format versions](../docs/protocol/mokly-format-versions.md), and
  [viewer namespace](../docs/protocol/mokly-viewer-namespace.md), under
  decisions 1 and 2.
- The [upgrade guide](../docs/guides/start/upgrade.md), under decision 2.
- [Cloud catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md) and
  [cloud artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md).
- The READMEs of [`mokly-static`](../crates/mokly-static/README.md),
  [the viewer's previews](../packages/viewer/src/previews/README.md), and
  [the viewer's shell](../packages/viewer/src/shell/README.md).

Replaced ways:

- The after copies of a static generation, `snapshots/after/**` → the after
  pane reads the current document under `static/mokly-generated/` in pinned
  delivery. Consumers: the writer in
  `crates/mokly-static/src/comparison_files.rs` and
  `comparison_output.rs`, the pinned pane addresses in
  `packages/viewer/src/shell/comparison_selection.ts`, the loader in
  `packages/viewer/src/previews/presentation.ts`, the static tests that read
  after copies, `tests/helpers/react_publication.ts`, the browser specs that
  load static panes, and the pages of Milestone 1. Moved in Milestone 2.
  Deleted in Milestone 3. Serve's live after copies stay, so
  `snapshotViewPath` keeps its after side.
- The before copy of a document whose bytes equal its current page → the
  current document, presented against the before snapshot address. Consumers:
  the writer, the viewer's before pane, and the tests that read such a copy.
  Moved in Milestone 5. Deleted in Milestone 6.

## Design

Pinned delivery is a comparison that reads the generation that the index's
`comparisonUrl` names: the static build, Mokly Cloud, and an embedded viewer.
Live delivery is Serve, where each compared row reads its own selected
generation.

### What a static generation holds

- A before copy of each screen view, component view, page, and Markdown
  document, unless all of these hold:
  - A current entry has the document's path on both sides, so the entry is
    not added, removed, moved, or case-renamed.
  - The before bytes equal the after bytes. The after bytes equal the current
    page without the probe parts.
  - No before document or copied public file loads the document in a nested
    frame through `iframe`, `frame`, `object`, or `embed`, under the rules of
    design call 16.
  - The embed scan resolved every local address and `<base href>` that it
    met, and each local address under the generated directory named a
    planned document or a generated resource.
- Every before stylesheet, asset, and public file, and the two viewer faces
  at `snapshots/mokly-viewer/fonts/`, as today.
- The details and the previews of the removed entries, as today.
- No after file.

### Panes

- In pinned delivery, the after pane fetches the current document
  `static/mokly-generated/{viewRoute}` from the source origin root. The pane
  presents it against its own address, so its resources resolve to the
  current files under `static/`.
- In pinned delivery, the before pane fetches
  `snapshots/before/mokly-generated/{viewRoute}` of the before path from the
  generation. Under decision 1, the before pane of a view whose before bytes
  equal its current page fetches the current document instead. The pane
  presents it against the before snapshot address, so its stylesheets,
  assets, and faces resolve on the before side.
- In live delivery, both panes read the selected generation, as today.

### Design calls

These are my calls, made on 2026-12-01 under the decision test.

1. "Unchanged" means equal bytes, under the decision of 2026-10-27. A rule on
   the review state `unchanged` was rejected. A screen's comparison material
   leaves out the markup inside the component instances that both sides share,
   in `crates/mokly-compare/src/material_nodes.rs`, and it normalizes
   whitespace. So a screen whose component markup changed keeps the state
   `unchanged` while its bytes differ, and the viewer still compares it,
   because a changed component affects it. Its before pane would show the new
   markup. The byte rule also covers a changed view with equal HTML, such as a
   stylesheet-only change: its before pane shows the current HTML with the
   before stylesheets.
2. Every before resource stays. A before stylesheet resolves its `url()` and
   `@import` addresses on the before side, and neither the viewer nor a host
   can redirect a request that a stylesheet makes. Skipping equal before
   resources needs a list of the skipped files or rewritten snapshot bytes.
   The follow-up [snapshot-resource-copies.md](./follow-ups/snapshot-resource-copies.md)
   measures their cost.
3. A before document that another before document embeds keeps its copy. A
   nested frame of a before pane loads its document as a frame URL on the
   before side, and that document resolves its own resources against its own
   address. A nested frame that loaded the current document would show the
   current resources. Today the build writes every before document, so this
   rule keeps embedded documents working. The closure gap of Serve stays in
   [embedded-document-closures.md](./follow-ups/embedded-document-closures.md).
4. Moved and case-renamed entries keep every before copy. The decision of
   2026-10-27 compares a before file with the after file at the same path,
   and a move pairs two paths. Moves are rare, so the copies cost little.
5. Pages and Markdown documents follow the byte rule but carry no marker. No
   pane presents them. Only a nested frame or a removed preview reads their
   before copy, and a removed entry keeps every copy.
6. The generation name keeps its algorithm and hashes only the files that the
   generation holds. The deployment id still covers the current documents.
   The shell's deployment fence checks the deployment before the panes read
   their documents, and it reloads the page when that check finds a new
   deployment. A replacement after the check is not fenced: the pane
   documents, the resources that the panes load, and the Current stage
   frames can read the new deployment. The follow-up items
   `static-pane-deployment-mix.md` and `static-stage-frame-deployment-mix.md`
   own that gap, and the status line of static delivery names it. A name
   that also hashes the current documents was rejected, because it would no
   longer name the files under its root. Deployment Identity of
   `mokly-export-browser.md` keeps that decision. An embedded viewer with
   object sources has no deployment fence, so its after panes read the
   host's current files, as its current frames already do. Mokly Cloud gives
   each publication its own origin, so its files never change. Corrected on
   2026-12-02 after the second review: the first text said that the fence
   reloads the page whenever a new deployment replaces the current
   documents.
7. Serve and its details do not change, and only `build` marks views. Cal's
   decision keeps Serve as it is. Serve's current documents can also change
   while a comparison is open, so live panes need the copies of the selected
   generation.
8. A pane keeps the probe parts of a current document. The script and the
   template sit in `<head>`, the link attributes are `data-` attributes, and
   the pane frame runs no script, so they render nothing. Stripping them was
   rejected, because it adds a presentation edit that changes no pixel.
9. In pinned delivery, a comparison loader accepts only addresses beneath the
   generation's `snapshots/before/` and beneath `static/mokly-generated/` at
   the source origin root. Live loaders keep both snapshot sides.
10. The loader shares one fetch of a document between the panes that present
    it, and it caches one presentation for each fetched address and base. The
    cache stays per compared row and loaded comparison, as the pane contract
    requires.
11. `data-mokly-preview-source` names the fetched document address.
12. The readers accept the marker on any view and add no check for it. The
    viewer applies it only to a view with both sides of an entry whose
    `before` path equals its path. A check that rejects a misplaced marker
    would be new validation.
13. The new viewer reads the publications of earlier releases. They carry no
    marker, they hold every before copy, and they hold the current documents
    that the after pane reads.
14. Mokly Cloud needs no receiver change. Its receiver checks only that the
    comparison files sit under the generation root. The app hosts the
    workspace `@mokly/viewer`. The catalogue server sends CORS to the app
    origin on every catalogue path, the current documents included, with
    `no-cache`.
15. The build sets `sameDocument` on a view when it compares the view's
    before render bytes with its head render bytes at the same route, and
    they are equal. The head render bytes are the current document without
    the probe parts. Only views of current screens and components whose
    `before` path equals their path, with both sides, take part. The check
    reads each eligible head view once, as the earlier after writer did.
    Carrying the classification's equal-document flag into the result was
    rejected, because that flag lives in the comparison crate that Serve
    shares, and it also requires equal retained metadata. Call made on
    2026-12-01, after Cal's answers.
16. The writer keeps the before copy of each document that any before
    document or copied public file loads in a nested frame, as a browser
    reads that file. This holds also when the embedding document's own copy
    is skipped, because its current document, presented against the before
    address, resolves the nested frame on the before side. The writer never
    skips a route that a removed entry's preview reads. The scan,
    `EmbeddedDocuments` in `crates/mokly-static/src/comparison_embeds.rs`,
    follows these rules:
    - An HTML `iframe` loads its `srcdoc` document when it has one, else its
      `src`. `frame` and `embed` load `src`, and `object` loads `data`. Only
      an HTML `iframe` reads `srcdoc`, and the scan reads each `srcdoc`
      document in turn. It visits only elements in the HTML namespace, and
      it skips `template` contents, for the embeds and for `<base href>`
      alike.
    - It resolves embed addresses and `<base href>` values as a browser and
      a static host do. It trims leading and trailing spaces and control
      characters, removes tabs and newlines inside the address, and reads a
      backslash as a slash. It reads `dir/`, `.`, and `..` as their
      `index.html`, and `dir` as `dir/index.html` when that route is
      planned. An address with a URL scheme, such as `about:blank`, or with
      a host, such as `//example.com/`, stays external. An empty address and
      a fragment of the same document name no target.
    - When it meets a local address or a local `<base href>` that it cannot
      resolve, the writer keeps every equal before document that it holds,
      not only the embedded ones. It does the same when a local address
      under the generated directory names no planned route and no generated
      resource. `EmbeddedDocuments::check_resources` checks those addresses
      after the resource copies.
    - It reads each copied public file through
      `mokly_html::delivered_document::read`, which `collect_file` calls. The
      reader chooses by the `mime_guess` type of the path. It parses HTML
      types and unknown types as HTML. It parses XML types, `text/xml`,
      `application/xml`, and every `+xml` type, as HTML and also as XML,
      with `roxmltree` 0.21.2, so the XML parse can only add targets. It
      skips every other known type, because no browser renders it as markup:
      stylesheets, scripts, JSON, plain text, Markdown, CSV, images, audio,
      video, fonts, PDF, and archives. It decodes a UTF-8 or UTF-16
      byte-order mark.
    - So an unknown type or an address that the scan cannot read costs extra
      copies, never a broken pane.

    Call made on 2026-12-01, after Cal's answers. Widened on 2026-12-02 after
    the review: the first scan read only public files whose names end in
    lowercase `.html` or `.htm`, so it missed a wrapper such as `bridge.HTML`,
    and it did not count `frame[src]`. Changed again on 2026-12-02 after the
    second review: the scan dropped the equal snapshot that a directory
    address, a padded address, a UTF-16 wrapper, or an XHTML wrapper embeds,
    and it kept targets that no browser loads: the `src` page of an `iframe`
    with a `srcdoc`, the targets in `template` contents and in foreign
    elements, and the targets that it found in the bytes of a known type
    that no browser renders as markup, such as a PDF file. The fallback
    extends the embedded-document decision of the before side rule.

17. Under decision 2 option A, the pages that state the version rule say that
    the layout of a comparison generation has no number of its own. A viewer
    that does not know a layout shows the comparison failure when it requests
    a pane document that the layout omits. The upgrade guide and the format
    versions page name the comparisons that still load in an earlier viewer:
    those of removed components and variants. The upgrade guide tells
    embedders to upgrade `@mokly/viewer` with the CLI. Call made on
    2026-12-01, after Cal's answers. Narrowed on 2026-12-02 after the review:
    the first text gave the failure for every comparison of a new build.

## Decisions

The options check of 2026-12-01 added option D to decision 1 and changed its
recommendation from A to D. It added options D and E to decision 2. Its
report is `.context/comparison-copies-by-reference/options-check-1.md`.

User decisions (2026-12-01): Cal chose option D of decision 1 and option A of
decision 2, the recommended options. The build marks each view whose before
bytes equal its current page, and no format number changes. The texts below
are the record of the two decisions as Cal received them.

### 1. How a pane finds an uncopied before document

Answer (2026-12-01): option D.

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `crates/mokly-model/src/public_detail.rs:30`,
  `packages/viewer/src/shell/comparison_selection.ts:76`, and
  `docs/protocol/mokly-comparison-serving.md:47-50`.
- **Terms:**
  - **Entry detail:** the JSON file of one entry under
    `mokly-viewer/entries/`. It lists each view with its axes and review
    state.
- **Background:** Under the byte rule, the build writes no before copy of a
  view whose before bytes equal its current page without the probe parts.
  The review state cannot tell the viewer which views those are, as design
  call 1 says. The pane contract says that the viewer derives each address
  from the entry's path, the view axes, and the view state, with no
  descriptor and no second pointer.
- **Problem:** The viewer must know which views have no before copy. The
  index and the details carry nothing that says so.
- **Impact if no action:** The build keeps every before copy, so the before
  half of the repeated copies stays.
- **Root question:** How does the viewer learn which document the before pane
  of a view presents?
- **Options:**
  - **A.** The build adds `sameDocument: true` to each view of an entry
    detail whose before copy it skipped. The viewer presents the current
    document against the before address for a marked view. Earlier
    publications carry no marker and hold every copy, so the viewer reads
    them unchanged. It adds one optional detail field, its generated type,
    the fixture, and the viewer's view mapping. The marker must follow every
    exception of the writer's skip. Effort: Medium.
  - **B.** The viewer requests the before copy and falls back to the current
    document when the host answers 404. It needs no format change. Each
    uncopied view costs one failed request. A host that answers 403 for a
    missing file, such as a private S3 bucket, or that serves a fallback page
    with 200, breaks the comparison. A copy that is lost for any other reason
    shows the current page as the before version, so a changed view looks
    unchanged. Effort: Small.
  - **C.** The generation holds one list of the views without a before copy,
    and the viewer fetches it with the comparison. It needs no detail change.
    It adds a versioned file, one request, and a second source beside the
    details. Effort: Medium.
  - **D.** As A, but the marker states a fact about the view:
    `sameDocument: true` means that the view's entry has the same path on
    both sides and that its before bytes equal its current page without the
    probe parts. The writer skips the before copy of each marked view, unless
    another before document embeds it. In pinned delivery, the viewer
    presents the current document against the before address for each marked
    view. The generation holds the same files as under A. Effort: Medium.
- **Left out:**
  - A rule on the review state `unchanged` without a marker. It shows the new
    component markup on the before side when only a component's markup
    changed, so the comparison hides the change.
  - Keeping every before copy. It fails the goal of Cal's decision.
  - A stub file at each skipped path. It keeps one file for each view, and a
    released viewer would show the stub as the before page.
  - A before address or a digest for each view in the detail. D is better on
    every point: few views repeat another view's bytes, and each view would
    carry a path or a long digest.
- **Wider fix:** D. Its marker stays true whatever a later rule of the writer
  keeps or skips.
- **Previous examples:** The unmerged plan at commit `181e44f2` on branch
  `conductor/dedup-4-skip-equal-before-snapshots` proposed the same marker on
  2026-10-27. The detail's view `state`, `ignoredIds`, and `before` came the
  same way, as additive optional fields.
- **Related:** Decision 2 sets the format number of the marker.
- **Recommendation:** D, in place of the first recommendation A. It costs the
  same as A, keeps the marker a fact about the view like `state`, and does
  not depend on the writer's exceptions.
- **Action:** ask the user, because the recommended option adds a field to
  the entry detail, a boundary that no requirement covers.

### 2. Whether the layout takes a new format number

Answer (2026-12-01): option A.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-format-versions.md:26-36`,
  `docs/protocol/mokly-catalogue-serialization.md:97-104`,
  `docs/protocol/mokly-viewer-namespace.md:80-86`, and
  `docs/protocol/cloud/mokly-artifact-compatibility.md:112-126`.
- **Background:**
  - A format number changes when the shape or the interpretation of its
    format changes. An optional field is additive and keeps the detail's
    number. A removal, a changed meaning, or an incompatible path requires a
    new number.
  - Mokly Cloud accepts only upload envelope 3, ownership marker 3, and index
    9, and answers HTTP 426 to every other version. It runs no content check
    of the details yet. A format change replaces every reader of the old
    format in the same change.
  - Customers and cloud builds publish with released CLIs, so a new layout
    reaches stored publications only after a release. The cloud also shows
    publications that the released 0.23.0 CLI built.
  - A static build ships its own viewer, and the web app uses the workspace
    viewer. The desktop app bundles the viewer of its own release and ships
    apart from npm. A React host can embed a released `@mokly/viewer`.
- **Problem:** A new build's generation lacks the after copies that a released
  viewer requests. No number covers the layout of a generation, and each
  number that a released viewer checks has a high cost to raise.
- **Impact if no action:** The format pages stay silent on the layout change,
  and the version rows of Milestone 4 cannot be written.
- **Root question:** Which version boundary, if any, covers the layout of a
  comparison generation, so that an older viewer fails clearly?
- **Options:**
  - **A.** Add no number. The marker keeps entry detail 4 as an additive
    optional field, the index keeps 9, and the cloud gates stay. The new
    viewer reads both layouts. A released viewer in a React host or an old
    desktop install shows "The comparison could not be loaded." for a new
    build. The upgrade guide tells embedders to upgrade `@mokly/viewer` with
    the CLI. Effort: Small.
  - **B.** Raise the entry detail number to 5. The new viewer reads only 5,
    so the app cannot show stored publications until the reset of the deploy
    runbook removes them. The receiver runs no content check, so new uploads
    from released CLIs also stop showing in the app. Effort: Medium.
  - **C.** Raise the index number to 10. A released viewer rejects a new
    catalogue with the version error. The cloud refuses every upload from a
    released CLI with HTTP 426 until a release writes index 10, and the new
    viewer rejects stored publications. Effort: Medium.
  - **D.** As A, plus a layout number. `build` writes an optional index field
    such as `comparisonLayout: 2`, and its absence means layout 1. From this
    release on, the viewer checks it before it reads a pinned generation, and
    an unknown number fails only that comparison. Released viewers fail as
    under A, and later layout changes fail clearly. Effort: Medium.
  - **E.** As C, with a transition. The receiver and the workspace viewer
    accept index 9 and 10 with one reader until the release that writes 10
    ships and the reset removes stored publications. Old React hosts and old
    desktop installs show the version error for a new catalogue. It reverses
    the cloud decision against two format families. Effort: Large.
- **Left out:**
  - A null `comparisonUrl` with the root in a new field. The receiver rejects
    a ready upload without a generation root.
  - A new generation path. A released viewer accepts any root on the same
    origin, and the cloud requires `mokly-viewer/diffs/generations/`.
  - A layout number in a file inside the generation. D is better on every
    point, because an index field costs no request.
- **Wider fix:** D. No current number covers the layout of a generation.
- **Previous examples:** The unmerged plan at commit `181e44f2` recommended an
  unreleased index number while one existed. No unreleased number exists now.
  The upgrade guide asked embedders to upgrade `@mokly/viewer` with each
  earlier breaking release.
- **Related:** Decision 1 adds the field that this decision numbers.
- **Recommendation:** A. Customers keep publishing and stored publications
  stay readable. Release the desktop app before the npm release that writes
  the new layout. D protects later layout changes best.
- **Action:** ask the user, because each option has a real cost: a silent
  comparison failure in old viewers, refused uploads, or unreadable stored
  publications.

## Milestone 1: Documentation and protocol for the after side

Depends on: none

State that a static generation holds no after copy, and that the after pane of
a pinned comparison reads the current document. Each changed page gets a status
line that links Milestone 2 or 3, the milestone that builds its missing
behaviour.

- [x] `mokly-comparison-serving.md`, Generation And Serving and Build And
      Publish: a build's generation holds the before side and the removed
      entries' files, and no after copy. Serve's selected generations keep
      both sides. The shell derives every pane address from the generation
      root or the source origin root and the entry's path. The generation name
      hashes the files that it holds. Put Cal's decision in force beside the
      rule.
- [x] `mokly-export.md`, Changes In The Output, and `mokly-changes-serving.md`:
      the generation holds the before side, and the after side reads the
      current documents.
- [x] `mokly-export-delivery.md`, Static Comparisons and the CORS paragraph:
      the generation keeps the before snapshot bytes and paths. Pane reads of
      the current documents need the same CORS, `nosniff`, and `text/html`
      rules.
- [x] `mokly-artifact-paths.md`, Comparison And Preview Paths and Frames And
      Reverse Mapping: an after snapshot path names a file of a live
      generation. A pinned after pane uses the current document path.
- [x] `mokly-comparison-panes.md`, Presentation and Embedded Fetch Set: the
      addresses that each delivery accepts, the base of each pane, and the
      current documents in the embedded fetch set.
- [x] `mokly-frame-probe.md`, Delivery Constraints: a pane presents a current
      document with its probe parts inert. Before snapshots never embed the
      script.
- [x] `mokly-removed-previews.md`, Frames And Lifecycle: live comparison
      loaders also accept the after side, and pinned comparison loaders accept
      the current documents.
- [x] `docs/protocol/cloud/catalogue-hosting.md`, Viewer Resource Reads: the
      after pane reads the current document.
- [x] `mokly-selected-comparisons.md` and the guide
      `docs/guides/catalogue/changes.md`: a static build reads its after
      documents from the current documents.
- [x] Run `npm run format:check`, `npm test -- tests/markdown_links.test.ts`,
      and `cargo xtask check --suite repository`. Evidence:
      `.context/comparison-copies-by-reference/m1-checks.md`. The repository
      suite stopped on a full disk here, and it passed in Milestone 2.

## Milestone 2: Pinned after panes read the current page

Depends on: 1

The viewer's pinned after pane reads the current document. The build still
writes after copies, so the product works at the end of the milestone.

- [x] In pinned delivery, derive the after address from the current document
      path at the source origin root, and present it against its own address.
      Let the pinned loader accept `static/mokly-generated/` addresses and no
      `snapshots/after/` address. Keep live delivery unchanged.
- [x] Keep the comparison failure copy apart from the loader's snapshot
      sides, so that a pinned comparison without an after side still reads
      "The comparison is unavailable."
- [x] Test the addresses of each delivery, the loader's confinement, and the
      base of each pane. Move the tests and browser specs that expect a pinned
      after snapshot, with every assertion.
- [x] Update the READMEs of `packages/viewer/src/previews` and
      `packages/viewer/src/shell`.
- [x] Remove each status line that links only Milestone 2, and narrow each
      line that also links Milestone 3 to its Milestone 3 part.
- [x] Run the targeted viewer, Node, and browser tests. Evidence:
      `.context/comparison-copies-by-reference/m2-checks.md`.

## Milestone 3: The build writes no after copy

Depends on: 2

`build` stops writing the after side. Every before copy stays.

- [x] `mokly-static`: write no after side. Test the exact file set of a
      generation and that its name hashes exactly those files.
- [x] Move the tests that read static after copies to the current documents,
      with every assertion: the static Node tests, the Rust output tests under
      `crates/mokly-static/src/_tests_/comparison/`, `crates/mokly-cli/tests/`,
      and the browser specs that assert a static generation's after files.
      `tests/helpers/react_publication.ts` reads Serve's selected generations,
      so it stays.
- [x] Run `cargo xtask mokly-fixtures` and commit its output.
- [x] Update `crates/mokly-static/README.md`. Remove the status lines that
      Milestone 1 added.
- [x] Run the targeted tests and the mockup check of `AGENTS.md`. Evidence:
      `.context/comparison-copies-by-reference/m3-checks.md`.

## Milestone 4: Documentation and protocol for the before side

Depends on: 1, and the answers to decisions 1 and 2

State the byte rule, its exceptions, the kept before resources, and the
answers. Each changed page gets a status line that links Milestone 5 or 6, the
milestone that builds its missing behaviour.

- [x] Record the answers to decisions 1 and 2 in this plan with their dates.
- [x] `mokly-comparison-serving.md` and `mokly-export-delivery.md`: the byte
      rule, the embedded, moved, and renamed exceptions, and the kept before
      resources, with the decisions in force.
- [x] `mokly-shell-delivery.md`, Entry Detail, and
      `mokly-catalogue-serialization.md`, Versions: the `sameDocument` marker
      of decision 1, option D.
- [x] `mokly-comparison-panes.md` and the cloud catalogue hosting page: the
      before pane of a view without a before copy.
- [x] `mokly-format-versions.md`, `mokly-viewer-namespace.md`, and the cloud
      compatibility page: the version rule of decision 2, option A.
- [x] `docs/guides/start/upgrade.md`: the step that decision 2 needs for
      embedders and hosts. The `external docs implementor` writes it.

## Milestone 5: The marker

Depends on: 3, 4

`build` marks each view whose before copy the byte rule would skip, and the
viewer reads the marker. The build still writes every before copy, so the
product works at the end of the milestone.

- [x] `mokly-model`: add `sameDocument` to `DetailView`. Run
      `cargo xtask generate-types`, and add one marked view to
      `docs/protocol/fixtures/entry-details-v4.json`.
- [x] `mokly-static`: compute the marker of each view from the bytes that the
      build writes, under design call 15, and set it on the current details
      before `identity::finalize`.
      Test equal and different bytes, a stylesheet-only change, a component
      markup change, moved and renamed entries, added and removed views, and
      an embedded document. Test that a failed head read returns the mapped
      error.
- [x] Viewer: carry the marker through the detail view mapping in
      `packages/viewer/src/catalogue/shell_model.ts` and
      `packages/viewer/src/shell/public_compared.ts` to the compared frames.
      In pinned delivery, the before pane of a marked view presents the
      current document against its before address. Test the selection, one
      fetch for both panes, and the base.
- [x] Pass the build and the repository, viewer, and browser suites.

Orchestrator call (2026-12-02): Allow the field initialization and pattern
edits that the shared Rust type requires in Serve and the comparison test. A
failed head read uses the same error mapping as a failed before read and
fails the build.

Implementation calls (2026-12-02):

- Keep the explicit base path in the viewer's comparison record. Use the
  entry path as the snapshot address fallback when the detail omits `before`.
  The marker can select a source only when the detail supplies the base path.
- Share in-flight body reads by source. Keep the rendered presentations by
  pane address to avoid retaining a second copy of the fetched HTML.

Implementation call (2026-12-02, after the second review): `same_document`
finds the view of the marker by its route,
`routes::view(&entry.metadata.path, view.viewport, view.color_scheme) == plan.route`,
in place of a match of the viewport and the colour scheme. The route names the
before file that the writer omits, so the marker and the omitted file name one
view by construction. A match by the two axes was a seventh copy of the view
match rule. The six other copies stay for the follow-up item
`detail-view-match-copies.md`. The test
`marker_follows_the_route_of_the_omitted_snapshot`, in
`crates/mokly-static/src/_tests_/comparison/marker_route_tests.rs`, gives a
plan whose viewport disagrees with its route and asserts the marker on the
view of the route.

Evidence: `.context/comparison-copies-by-reference/m5-checks.md`.

## Milestone 6: The build skips repeated before copies

Depends on: 5

- [x] `mokly-static`: skip the before copy of each marked view and of each
      equal page and Markdown document, under design calls 5 and 16. Test the
      exact file set.
- [x] Add a static Node test with one changed screen, one unchanged screen, a
      stylesheet-only change, and a component markup change. Assert the
      generation files and the markers.
- [x] Add a browser spec: a static comparison of a marked view requests no
      before document, its before pane shows the before stylesheet, and no
      request fails.
- [x] Viewer: give each row of a variant set the `before` path of its held
      detail, so a marked sibling view reads the current page and a moved
      sibling reads its previous path.
- [x] Run `cargo xtask mokly-fixtures` and commit its output.
- [x] Delete `skip-equal-before-snapshots.md`. Update
      `snapshot-resource-copies.md`, `unread-comparison-snapshots.md`,
      `embedded-document-closures.md`, and `asset-copies-retain-payloads.md`.
      Add an item for the unused `FRAME_PROBE_WIRE` constant in
      `crates/mokly-model/src/versions.rs`, which the options check found
      outside the scope. Run the fresh check of changed items.
- [x] Update the READMEs. Remove the status lines that Milestone 4 added and
      that link Milestone 5 or 6.

Implementation calls (2026-12-02):

- Buffer up to 16 MiB of equal before document bytes. Keep excess bytes in the
  private stage until the writer knows which nested documents it must keep.
- Keep embed targets from the closure route and from a portable authored base
  that a comparison pane or removed preview uses.

Implementation call (2026-12-02, after the second review): `StageWriter::open`
takes the spill limit of the held documents as a parameter, and the
production opener, `open_stage` of the output transaction, passes
`BEFORE_DOCUMENT_MEMORY_LIMIT`, 16 MiB, from
`crates/mokly-static/src/transaction.rs`. The test
`restores_late_embed_targets_and_removes_the_scratch_directory`, in
`crates/mokly-static/src/_tests_/comparison/embed_tests.rs`, runs the
retention test again with a limit that splits the held documents between
memory and scratch, on an in-memory stage. It asserts the restored bytes of
each late embed target and that no scratch entry is left, so the spill path
has a standing test. The fallback test of the same file uses the same split
limit. The follow-up item `stage-entries-before-install.md` recommends an
unnamed scratch file for the spill, after the merge. A check of the stage
before installation stays an option there that needs the user, because it
adds a build failure and reverses the user decision of 2026-11-03 to check
data once.

Evidence: `.context/comparison-copies-by-reference/m6-checks.md`.

## Milestone 7: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Measure the example build with the base equal to `HEAD` and with an
      older base. Save the evidence under
      `.context/comparison-copies-by-reference/`. Put the numbers in the pull
      request description.
- [x] Smoke-test the compare modes and a removed entry of a static build in a
      browser. Save the screenshots under
      `.context/comparison-copies-by-reference/`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      Evidence: `.context/comparison-copies-by-reference/gate/summary.txt`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings, then
      apply the fix rule: fix the `fix now` findings, record follow-up items
      under `plans/follow-ups/` for the rest, re-review once, and report.
      User decision (2026-12-02): review finding 1, "Static comparisons can mix
      two deployments", takes option C, each static deployment at its own fixed
      addresses, as its own change in a separate top-level workspace. This
      branch merges without a fix for it. The follow-up items
      `plans/follow-ups/static-pane-deployment-mix.md` and
      `plans/follow-ups/static-stage-frame-deployment-mix.md` hold the work, and
      the status line of `docs/protocol/mokly-export-delivery.md` names the gap
      until then. Evidence of the review:
      `.context/reviews/calummoore/comparison-copies-by-reference-nvrk/findings.md`.

- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      the measurements, and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the deploy, open a published comparison in Mokly Cloud. Check that
      both panes load and that no pane request fails.
- [ ] Merge the desktop release that carries the new viewer before the npm
      release that writes the new layout, so that desktop installs read the
      new publications.
