# No rule protects earlier viewers from layout changes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: option C of the
  check of finding 53, the blocked wider fix of that finding. The branch
  fixed the finding itself with its option A.
- **Location:** `docs/protocol/mokly-format-versions.md:94-116` (Comparison
  Generation Layout), `docs/protocol/mokly-viewer-namespace.md:83-88`
  (Version Gates), and `docs/guides/start/upgrade.md:452-461`.
- **Reason:** The fix adds a requirement for each later layout change, and no
  recorded user decision covers it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Generation layout:** the set of files that a comparison generation
    holds, and their paths. It has no format number of its own.
  - **Earlier viewer:** the viewer of an earlier release that reads a
    catalogue of a later CLI, such as a released `@mokly/viewer` that a React
    host pins, or the viewer that a desktop app bundles.
  - **Pane document:** the HTML document that one side of a comparison
    presents. The pane frame then loads the document's stylesheets, images,
    fonts, and nested frames.
  - **Previous version:** the preview of a removed entry: its views rendered
    from the base commit, under `docs/protocol/mokly-removed-previews.md`.
  - **Skip list:** a known fix of
    [snapshot-resource-copies.md](./snapshot-resource-copies.md). A list in
    the generation names the before resources that the build skips, and a
    new viewer resolves a link to one of them to the current file.
- **Background:**
  - `docs/protocol/mokly-format-versions.md:94-116` gives the layout rule. A
    layout change keeps the numbers of the index, the entry detail, the
    upload envelope, and the ownership marker. A viewer that does not know a
    layout can request a pane document that the layout omits, and it then
    shows the comparison failure, not a version failure.
  - The rule records a user decision of 2026-12-01 on format numbers: a
    layout change raises no number. A new index or entry detail number was
    rejected, because the viewer then rejects stored publications and Mokly
    Cloud refuses or cannot show uploads from released CLIs. A layout number
    of its own was rejected, because it protects only the viewers that ship
    it. `docs/protocol/mokly-viewer-namespace.md:83-88` links the rule.
  - The rule says nothing about a layout change that omits or moves a file
    other than a pane document. The viewer fetches only the HTML of a pane.
    A missing stylesheet or image of a pane frame raises no error. So a later
    layout change that omits a before resource gives an earlier viewer a
    pane without that resource, and no comparison failure.
  - Example: the skip list of
    [snapshot-resource-copies.md](./snapshot-resource-copies.md). Each viewer
    without the list shows before panes without the skipped resources, with
    no comparison failure.
  - Each such change already goes to the user, because it changes a
    protocol rule. Step 4 of snapshot-resource-copies.md brings the skip list
    to the user with its cost for earlier viewers.
  - Earlier viewers stay in use: a React host can pin a released
    `@mokly/viewer`, and a desktop app bundles the viewer of its own
    release. The Mokly Cloud app mounts the workspace `@mokly/viewer`, under
    `packages/app/README.md:21-22`, so it is a later viewer that reads
    earlier layouts.
  - A build in which nothing compares and no entry is removed writes no
    generation file, under
    [Before Side Of A Build](../../docs/protocol/mokly-comparison-serving.md#before-side-of-a-build).
    That rule applies first. Each exception in the next bullet applies only
    in a generation that holds a file.
  - The branch `calummoore/comparison-copies-by-reference-nvrk` changed the
    layout. A generation of `build` holds no after snapshot. A generation
    that holds a file holds no before snapshot that repeats a current page,
    with these exceptions:
    - A snapshot that a before document or a copied public file embeds. The
      build holds the bytes of each before document that repeats its current
      page, in `BeforeFiles::write` at
      `crates/mokly-static/src/comparison_pass_files.rs:65-67`.
      After the embed scan, it writes each held document that the scan
      selects, at `crates/mokly-static/src/comparison_deferred.rs:37-52`.
    - Every such snapshot, when the embed scan meets a local address or a
      `<base href>` that it cannot resolve, at
      `crates/mokly-static/src/comparison_embeds.rs:116-119` and `:136-139`.
      The same holds when an address under `mokly-generated/` names no
      planned document and no generated resource, which
      `EmbeddedDocuments::check_resources` finds at `:40-45`.
      `EmbeddedDocuments::contains`, at `:31-33`, then keeps every held
      document.
    - The snapshots of moved, renamed, and removed entries, as
      `docs/guides/start/upgrade.md:441-445` says.
  - The first docs of that change said that an earlier viewer fails for
    every comparison. The review corrected that on 2026-12-02.
    `docs/guides/start/upgrade.md:452-461` now ties the failure to a request
    for an omitted snapshot. It names the comparisons that still load, which
    are those of removed components and variants. It tells embedders to
    upgrade `@mokly/viewer` with the CLI.
- **Problem:** No requirement says what an earlier viewer gets when a later
  layout omits or moves a file other than a pane document: each file that it
  reads, a clear comparison failure, or a pane without those files and no
  failure. Each later layout change goes to the user, but each such decision
  chooses that result again, with no rule to start from.
- **Impact if no action:** One later decision can accept before panes that
  are wrong in earlier viewers, with no failure, and the next decision can
  choose another result. Embedders then cannot rely on one rule for earlier
  viewers.
- **Root question:** What must an earlier viewer show for a comparison or a
  previous version of a later generation layout?
- **Options:**
  - **A.** Change nothing. Each later layout change decides its own effect on
    earlier viewers. Cost: a later change can give earlier viewers wrong
    before panes with no comparison failure, when its own decision accepts
    it. Effort: Small.
  - **B.** Make the layout rule a requirement for each later layout change.
    An earlier viewer must either find each file that a comparison or a
    previous version reads, at the address that its own release uses, or
    miss the pane document and show the comparison failure. State the
    requirement in `docs/protocol/mokly-format-versions.md`, and link it from
    `docs/protocol/mokly-viewer-namespace.md`. The upgrade guide gives the
    case of each release, as it does now. B blocks the skip list of
    snapshot-resource-copies.md, and each other fix that only a new viewer
    redirects, unless the decision on that fix accepts wrong before panes in
    earlier viewers. B adds a requirement, so it needs the user. Effort:
    Small.
- **Left out:**
  - A layout number in the index, which a viewer checks before it reads a
    generation. The user decision of 2026-12-01 rejected it, because it
    protects only the viewers that ship it.
  - A new number of the index or the entry detail for each layout change.
    The same decision rejected it, because the viewer then rejects stored
    publications, and Mokly Cloud refuses or cannot show uploads from
    released CLIs.
  - Only two approaches remain, because that decision settled the version
    boundary of a layout change.
- **Wider fix:** B. Each later layout change then keeps earlier viewers
  correct or makes them fail clearly.
- **Previous examples:** Commit `423e23b63` of 2026-12-02 wrote the first text
  of the layout change in `docs/guides/start/upgrade.md`. It said that an
  earlier viewer fails for every comparison. The review of the branch
  `calummoore/comparison-copies-by-reference-nvrk` corrected it on the same
  day.
- **Related:**
  - [usage-record-format-versions.md](./usage-record-format-versions.md): the
    same class. It asks how a released reader learns that a catalogue follows
    newer usage rules, under the rules of
    `docs/protocol/mokly-format-versions.md`, where B here states the layout
    rule. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its skip
    list waits for this decision. Under B, the decision on the skip list
    must accept wrong before panes in earlier viewers, or choose another
    fix.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options B, C, and D each change the generation layout. Its option C also
    omits the before resources that no kept document reaches, which is the
    case of this item. So B
    here applies to each of them. Neither item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md):
    its option E deletes the write loop at
    `crates/mokly-static/src/comparison_deferred.rs:37-52` that this item
    cites, and its option C changes how that loop reads a spilled document.
    Neither changes which files the layout holds. Neither item waits for the
    other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): the
    Background here lists the fallback for a `<base href>` that the scan
    cannot resolve, at `crates/mokly-static/src/comparison_embeds.rs:116-119`,
    as an exception of the layout. Its option B narrows that fallback, so a
    generation then keeps fewer snapshots in that case. Neither item waits
    for the other.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md):
    the same section and the same cause. An earlier viewer that a desktop app
    bundles fails on the layout of the branch
    `calummoore/comparison-copies-by-reference-nvrk`, so that task releases
    the desktop app before the npm release. Neither item waits for the other.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md) and
    [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    on 2026-12-02 the user chose their option C as its own change. Its
    deployment-folder form moves the documents and their resources, and the
    plan of that change asks the user which version rule an earlier viewer
    gets. Neither item waits for the other.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md): the same file. Its option B moves the lines of `docs/guides/start/upgrade.md` that this item cites. The branch that lands second updates them. Neither item waits for the other.
- **Recommendation:** B. Each later layout change then keeps earlier viewers
  correct or fails clearly, and a later decision can still accept wrong
  before panes on purpose.
- **Action:** decide after merge, because B adds a requirement for each later layout change, and no recorded user decision covers it.
