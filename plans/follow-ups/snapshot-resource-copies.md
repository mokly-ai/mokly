# Before snapshots repeat the current resource files

- **Severity:** Low. **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-01, from an outside-scope note of the closed "dedup 4"
  workspace of 2026-10-27, measured again on 2026-11-01. Rewritten on
  2026-12-02, when the branch `calummoore/comparison-copies-by-reference-nvrk`
  removed the after side and left only the before copies. Updated on
  2026-12-02 after the review of that branch: the cost of the skip list for
  earlier viewers, and a link to the open decision on the layout rule.
- **Location:** `crates/mokly-static/src/comparison_files.rs:33-41` and
  `:42-53` (the two copy loops of `write_resources`),
  `crates/mokly-static/src/comparison_output.rs:75-83` (`faces`), and
  `docs/protocol/mokly-comparison-serving.md:88-92`.
- **Reason:** The cost of these copies on a catalogue with large images is not
  known, and each known fix changes a protocol rule.

- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that a build with Changes
    writes. It holds the before side under `snapshots/before/` and no after
    side.
  - **Before resource:** a stylesheet, an asset such as a font or an image,
    or a public file that a before document reaches. The generation holds it
    at its relative path under `snapshots/before/`.
  - **Marked view:** a view whose entry detail carries `sameDocument: true`,
    because its before bytes equal its current page without the frame probe
    parts. The build writes no before snapshot of its document unless a
    before document or a copied public file embeds it, in
    `crates/mokly-static/src/comparison_pass_files.rs:64-66` and
    `crates/mokly-static/src/comparison_deferred.rs:37-52`. The build holds
    the bytes of such a snapshot until the embed scan ends. It scans the
    document only when it holds an `iframe`, `frame`, `object`, `embed`, or
    `base` element, the markup that the scan reads.
    It also writes
    every such snapshot when the embed scan meets a local address or a
    `<base href>` that it cannot resolve, or an address under
    `mokly-generated/` that names no planned document and no generated
    resource. `crates/mokly-static/src/comparison_embeds.rs:31-45`,
    `:116-119`, and `:136-139` hold that rule. The marker stays
    in both cases under the [same document rule](../../docs/protocol/mokly-entry-details.md#same-document).
  - **Pane:** one side of a comparison. The viewer presents the pane's
    document with its relative addresses resolved against the pane's
    presentation address, as `docs/protocol/mokly-comparison-panes.md` says.
- **Background:**
  - `write_resources` in `crates/mokly-static/src/comparison_files.rs`
    copies each generated stylesheet and asset of the base side at lines
    33-41, and each public file at lines 42-53, into `snapshots/before/`.
    `faces` in `crates/mokly-static/src/comparison_output.rs:75-83` copies
    the viewer's two faces into `snapshots/mokly-viewer/fonts/`.
  - The same build also writes the current files under `static/`, and the
    faces under `mokly-viewer/fonts/`.
  - The after pane presents the current document from `static/`, so its
    resources are the current files. The before pane of a marked view
    presents the current document against its before snapshot address, so
    its stylesheets and assets resolve under `snapshots/before/`.
  - `docs/protocol/mokly-comparison-serving.md:88-92` requires every before
    resource and the two faces, also when a resource equals the current
    file. Its decision gives the reason. A before stylesheet resolves its
    `url()` and `@import` addresses on the before side. No viewer or host can
    redirect a request that a stylesheet makes. A design call of 2026-12-01
    kept every before resource for that reason. It found that a skip needs a
    list of the skipped files or rewritten snapshot bytes.
  - On 2026-12-02, the branch at `2b3abade3` built `examples/basic` with the
    base equal to `HEAD`:
    - The generation held 54 before resources of 277,545 bytes: 50
      generated stylesheets, 3 generated assets, and 1 public file. All 54
      were byte-equal to their current files under `static/`.
    - It also held the two faces, 140,700 bytes, byte-equal to
      `mokly-viewer/fonts/`.
    - The whole output was 1,297 files and 38,890,134 bytes. The 56 copies
      were 4.3% of its files and 1.1% of its bytes.
    - With three small changes, 53 of the 54 before resources were
      byte-equal to their current files. The changes edited a component's
      markup, a stylesheet rule, and a screen's text.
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
      `docs/protocol/mokly-changes-serving.md:72-74`.
    - Store each snapshot resource once by its content address. This
      changes the snapshot layout and the generation name.
  - A fix that changes the layout of a generation meets the layout rule of
    `docs/protocol/mokly-format-versions.md:95-117`. The layout has no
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
     of a screen and from a `url()` in `examples/basic/design.css`. Commit
     the change.
  2. Build it with Changes, after `npm run build`. The `--out` path
     resolves against the directory of the configuration:
     - `npx mokly build --config examples/basic/mokly.config.json --base HEAD --out ../../.context/images-same`
     - After a second commit that changes the text of a few screens:
       `npx mokly build --config examples/basic/mokly.config.json --base HEAD~1 --out ../../.context/images-changed`
  3. In each output, compare each file under
     `mokly-viewer/diffs/generations/{generation}/snapshots/before/` that is
     not HTML with the file at the same relative path under `static/`.
     Compare each face under `snapshots/mokly-viewer/fonts/` with the file
     under `mokly-viewer/fonts/`. Count the files, the bytes, and the
     byte-equal files, and give their share of the files and bytes of the
     whole output.
  4. When the share is large, bring the known fixes to the user as a
     decision, with the cost of each fix for earlier viewers. Otherwise
     delete this item. In both cases,
     [generation-layout-requirement.md](./generation-layout-requirement.md)
     stays open, because its question does not depend on this measurement.
- **Impact if no action:** Each build with Changes copies every before
  resource, also when it equals its current file. In the example that is 54
  files and 277,545 bytes, and the two faces add 140,700 bytes. A catalogue
  with large images doubles their disk use and file count, and it reaches
  the 60,000-file upload limit of `docs/protocol/mokly-upload-validation.md`
  sooner.
- **Needs:** Nothing beyond a catalogue with large images. The task needs no
  deployed change and no credentials.
- **Done when:** The measurement is recorded, and the item is either
  replaced by a decision for the user or deleted.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same before resources. With the base equal to `HEAD`, no reader opens
    them. One measurement run can serve both items, so decide the before
    side together.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same copy loop, `write_resources`, which reads each before resource
    whole.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    the open decision on what an earlier viewer must show after a later
    layout change. Its option B blocks the skip list here, unless the
    decision on the skip list accepts wrong before panes in earlier viewers.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): its
    option E removes the byte hold that the write loop at
    `crates/mokly-static/src/comparison_deferred.rs:43-50` reads, and the
    Terms here cite that loop. Its option C changes how that loop reads a
    spilled document. Neither item waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): the
    Terms here copy the fallback for a `<base href>` that the scan cannot
    resolve, at `crates/mokly-static/src/comparison_embeds.rs:116-119`. Its
    option B narrows that fallback. Neither item waits for the other.
