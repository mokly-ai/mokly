# Before snapshots repeat the current resource files

- **Severity:** Low. **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-01, from an outside-scope note of the closed "dedup 4"
  workspace of 2026-10-27, measured again on 2026-11-01. Rewritten on
  2026-12-02, when the branch `calummoore/comparison-copies-by-reference-nvrk`
  removed the after side and left only the before copies. Updated on
  2026-12-02 after the review of that branch: the cost of the skip list for
  earlier viewers, and a link to the open decision on the layout rule.
  Updated on 2026-12-03 on the branch
  `calummoore/smaller-json-milestone-9-no-comparison-ib0a`: a build where no
  row compares and no entry is removed writes no generation file, so the
  Task builds on a base where some rows compare.
- **Location:** `crates/mokly-static/src/comparison_files.rs` (the resource
  loop and the public file loop of `write_before`),
  `crates/mokly-static/src/comparison_output.rs` (`faces`), and
  `docs/protocol/mokly-comparison-serving.md:113-118`.
- **Reason:** The cost of these copies on a catalogue with large images is not
  known, and each known fix changes a protocol rule.

- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that the index's
    `comparisonUrl` names, with the before side of a build with Changes.
  - **Before resource:** a stylesheet, an asset such as a font or an image,
    or a public file that a before document reaches, at its relative path
    under `snapshots/before/`.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page.
  - **Pane:** one side of a comparison, whose document the viewer presents
    with relative addresses resolved against the pane's presentation
    address, under `docs/protocol/mokly-comparison-panes.md`.
- **Background:**
  - A comparison generation holds the before side under `snapshots/before/`
    and no after side.
  - A build in which nothing compares and no entry is removed writes no
    generation file, under
    [Before Side Of A Build](../../docs/protocol/mokly-comparison-serving.md#before-side-of-a-build),
    which gives the exact checks. That rule applies first. Each retention
    exception below applies only in a generation that holds a file.
  - The before bytes of a marked view equal its current page without the
    script, template, and link attributes that the frame probe adds. In a
    generation that holds a file, the build writes no before snapshot of its
    document unless a before document or a copied public file embeds it, in the
    document loop of `write_before` in
    `crates/mokly-static/src/comparison_files.rs` and in
    `crates/mokly-static/src/comparison_deferred.rs:73-92`. The writer defers
    such a snapshot by route when the document holds no `iframe`, `frame`,
    `object`, `embed`, or `base` element, the markup that the scan reads. It
    also writes every such snapshot when the embed scan meets a local address
    or a `<base href>` that it cannot resolve, or an address under
    `mokly-generated/` that names no planned document and no generated
    resource. `crates/mokly-static/src/comparison_embeds.rs:33-43`,
    `:102-105`, and `:116-119` hold that rule. The marker stays in both cases
    under the [same document rule](../../docs/protocol/mokly-entry-details.md#same-document).
  - `write_before` in `crates/mokly-static/src/comparison_files.rs` copies
    each generated stylesheet and asset of the base side in its resource
    loop, and each public file in its public file loop, into
    `snapshots/before/`. `faces` in
    `crates/mokly-static/src/comparison_output.rs` copies the viewer's two
    faces into `snapshots/mokly-viewer/fonts/`.
  - Neither runs in a build that writes no generation file. In that case
    `append` returns at `crates/mokly-static/src/comparison_output.rs:34-38`,
    before it calls `write_before` at line 45 and `faces` at line 53.
  - The same build also writes the current files under `static/`, and the
    faces under `mokly-viewer/fonts/`.
  - The after pane presents the current document from `static/`, so its
    resources are the current files. The before pane of a marked view
    presents the current document against its before snapshot address, so
    its stylesheets and assets resolve under `snapshots/before/`.
  - `docs/protocol/mokly-comparison-serving.md:113-118` requires every before
    resource and the two faces in each generation of `build` that holds a
    file, also when a resource equals the current file. Its decision gives
    the reason.
    A before stylesheet resolves its
    `url()` and `@import` addresses on the before side. No viewer or host can
    redirect a request that a stylesheet makes. A design call of 2026-12-01
    kept every before resource for that reason. It found that a skip needs a
    list of the skipped files or rewritten snapshot bytes.
  - On 2026-12-02, the branch at `2b3abade3` built `examples/basic` from a
    clean checkout, in which `git status` shows no change, with the base
    equal to `HEAD`:
    - The generation held 54 before resources of 277,545 bytes: 50
      generated stylesheets, 3 generated assets, and 1 public file. All 54
      were byte-equal to their current files under `static/`.
    - It also held the two faces, 140,700 bytes, byte-equal to
      `mokly-viewer/fonts/`.
    - The whole output was 1,297 files and 38,890,134 bytes. The 56 copies
      were 4.3% of its files and 1.1% of its bytes.
    - Since 2026-12-03 such a build of a clean checkout writes no generation
      file, under the rule of no file above. The figures above show what such
      a build wrote before that change. An uncommitted
      edit to a screen makes a row compare, because the head side renders
      from the working tree.
    - With three small changes, 53 of the 54 before resources were
      byte-equal to their current files. The changes edited a component's
      markup, a stylesheet rule, and a screen's text. Rows compare in this
      build, so it still writes these copies.
  - With the older base `551d378db`, where most views changed, the
    generation held 41 before resources of 132,685 bytes. 13 of them, 15,584
    bytes, were byte-equal to their current files.
  - A receiver lists a digest as missing only when the project lacks that
    blob, under `docs/protocol/mokly-upload-validation.md:89-90`. Mokly Cloud
    stores equal bytes once for each project, under
    `docs/protocol/cloud/publication-upload.md:96-98`. So the copies cost
    disk, build time, and file count, but few upload bytes.
  - Three fixes are known. Each changes a protocol rule:
    - Skip each before resource that equals its current file, when every
      resource that it reaches also equals its current file. A list in the
      generation names the skipped files, and the viewer resolves a link to
      one of them to the current file. This changes the before side rule of
      `docs/protocol/mokly-comparison-serving.md`, and it adds a file that
      the viewer reads. Cost: each viewer without the list shows before
      panes without the skipped resources, and with no comparison failure.
      That is the viewer of each earlier release, such as a released
      `@mokly/viewer` that a React host pins. The viewer fetches only the
      HTML of a pane, and a missing stylesheet or image of a pane frame
      raises no error.
    - Rewrite the before snapshots so that a link to an equal resource names
      the current file. This changes the rule that snapshot bytes are the
      composed documents of each side, byte for byte, in
      `docs/protocol/mokly-changes-serving.md:75-77`.
    - Store each snapshot resource once by its content address. This
      changes the snapshot layout and the generation name.
  - A fix that changes the layout of a generation meets the layout rule of
    `docs/protocol/mokly-format-versions.md:97-119`. The layout has no
    number of its own. A viewer that does not know a layout shows the
    comparison failure when it requests a pane document that the layout
    omits. The rule says nothing about a layout that omits a resource.
    [generation-layout-requirement.md](./generation-layout-requirement.md)
    holds the open decision on that gap. Its option B blocks the skip list
    above, unless the decision on the skip list accepts wrong before panes
    in earlier viewers.
- **Task:**
  1. Make a catalogue with large images. On a temporary branch of this
     repository, add 20 PNG images of about 1 MB each under
     `examples/basic/specs/example/`. Reference each image from an `<img>`
     of a screen under `examples/basic/specs/example/screens/`, and from a
     `url()` in `examples/basic/styles.css`, relative to that stylesheet.
     Commit the change.
     - Use `styles.css`, because the last stylesheet rule of
       `examples/basic/mokly.config.json` applies it to those screens. The
       first matching rule applies, under
       `docs/protocol/mokly-configuration.md:98`. `design.css` styles only
       the pages under `design/library/` and `design/canvas/`.
     - The `src` of each `<img>` is a relative address. It resolves against
       the route of the screen's document under `static/mokly-generated/`.
       It must lead to `static/` and then to the repository-relative path of
       the image, under `docs/protocol/mokly-public-closure.md:52-56`.
     - For a screen at the path `{path}`, write one `../` for each segment
       of `{path}`, one more for `mokly-generated/`, and then
       `examples/basic/specs/example/{image}.png`.
  2. Make a second commit that changes the text of each screen that shows
     one of the images, so that the rows of those screens compare. A build
     of a clean checkout, in which `git status` shows no change, with the
     base equal to `HEAD` writes no generation file, under the rule of no
     file in the Background. So build it with Changes against the first
     commit, after `npm run build`. The `--out` path resolves against
     the directory of the configuration:
     `npx mokly build --config examples/basic/mokly.config.json --base HEAD~1 --out ../../.context/images-text`
  3. In the output, compare each file under
     `mokly-viewer/diffs/generations/{generation}/snapshots/before/` that is
     not HTML with the file at the same relative path under `static/`.
     Compare each face under `snapshots/mokly-viewer/fonts/` with the file
     under `mokly-viewer/fonts/`. Count the files, the bytes, and the
     byte-equal files, and give their share of the files and bytes of the
     whole output. The counts also hold before resources that no reader
     opens. The fix of
     [unread-comparison-snapshots.md](./unread-comparison-snapshots.md)
     writes fewer of them. It still keeps both faces in each generation that
     holds a file, and the resources that its kept moved, case-renamed, and
     fallback snapshots reach. Say beside the counts whether that fix has
     landed.
  4. Bring the counts and the known fixes to the user as a decision, with
     the cost of each fix for earlier viewers. No rule gives a share that is
     large enough for a fix, so the user decides it. When the user chooses
     no fix, delete this item. In both cases,
     [generation-layout-requirement.md](./generation-layout-requirement.md)
     stays open, because its question does not depend on this measurement.
- **Impact if no action:** Each build with Changes that writes a generation
  file copies every before resource, also when it equals its current file. In the example with three small changes, 53 of the 54
  before resources equal their current files, and the two faces add 140,700
  bytes. A catalogue with large images doubles their disk use and file
  count, and it reaches the 60,000-file upload limit of
  `docs/protocol/mokly-upload-validation.md` sooner.
- **Needs:** Nothing beyond a catalogue with large images. The task needs no
  deployed change and no credentials.
- **Done when:** The counts of step 3 are in the decision item that step 4
  adds, or in the commit message that deletes this item. This item is then
  replaced by that decision item or deleted.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same before resources, with another question. That item has the kind
    Fix after merge. Its option C writes a before resource only when a kept
    document reaches it, so it writes fewer resource copies that no reader
    opens. It keeps both faces in each generation that holds a file, and the
    resources that its kept moved, case-renamed, and fallback snapshots
    reach. This item asks about the copies that a reader opens and that
    equal their current files. The Task here counts fewer copies after that
    fix, so run it after the fix when you can. Neither item waits for the
    other.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same copy loop in `write_before`, which reads each before resource whole.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    the open decision on what an earlier viewer must show after a later
    layout change. Its option B blocks the skip list here, unless the
    decision on the skip list accepts wrong before panes in earlier viewers.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): its
    option E deletes the write loop at
    `crates/mokly-static/src/comparison_deferred.rs:73-92` that the
    Background here cites, and its option C changes how that loop reads a spilled
    document. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): the
    Background here copies the fallback for a `<base href>` that the scan cannot
    resolve, at `crates/mokly-static/src/comparison_embeds.rs:102-105`. Its
    option B narrows that fallback. Neither item waits for the other.
  - [frame-fact-defaults-to-skip.md](./frame-fact-defaults-to-skip.md): its
    option B replaces `before_embed_markup`, the fact behind the deferral by
    route that the Background here copies. Neither item waits for the other.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B keeps the copies of the before resources, the public files, and
    the viewer faces on the calling thread, in their present order. These
    are the copies that this item measures, so a fix here changes the loops
    that B there keeps. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C gives one list of what a pane loads, from the closure. The skip
    list here needs the resources that each before resource reaches, so it
    can read that list. Neither item waits for the other.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    it checks on Mokly Cloud that the before pane of a marked view loads its
    stylesheets from `snapshots/before/`. Those are the copies that this
    item measures, and the skip list would send those reads to `static/`.
    Neither item waits for the other.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    skip list and the rewritten snapshots make before panes read current
    files under `static/`. That item records how such reads can mix two
    deployments, and its chosen option C moves the current files to
    addresses of their own deployment. Neither item waits for the other.
