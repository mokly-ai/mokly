# Store each equal before snapshot only once

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from the closed "dedup 4" workspace, and its
  unmerged plan at commit `181e44f2` on branch
  `conductor/dedup-4-skip-equal-before-snapshots`. Split on 2026-12-01 into
  this parent item and three decision items.
- **Location:** `crates/mokly-static/src/comparison_files.rs:22`,
  `crates/mokly-compare/src/comparison_consumer.rs:47`,
  `crates/mokly-compare/src/projection_detail.rs:13`,
  `crates/mokly-compare/src/capture_generation.rs:173-176`,
  `crates/mokly-server/src/comparison_capture.rs:151`,
  `crates/mokly-model/src/detail_validation.rs:16`,
  `docs/protocol/mokly-changes-serving.md:52-71`,
  `docs/protocol/mokly-comparison-panes.md:74-90` and
  `docs/protocol/mokly-catalogue-serialization.md:131-135`. The code lines
  are those of commit `c3e1026b3`.
- **Reason:** The work waits for three open decision items,
  `equal-before-snapshot-version-guard.md`,
  `equal-before-snapshot-reader-checks.md` and
  `equal-before-snapshot-embedded-documents.md`, and for the generation rule
  of 2026-11-28 in the code.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that a build with Changes
    writes. It holds `snapshots/before/` and, except in the output of
    `mokly publish`, `snapshots/after/`.
  - **Pane:** one side of a comparison. The before pane shows the base side,
    and the after pane shows the head side. The viewer shows the snapshot
    HTML with its relative addresses resolved against the pane's own
    snapshot address. A frame inside the pane loads its document as a plain
    request on that side.
  - **After root:** the place where the after pane of a comparison reads
    its documents: `snapshots/after/` of the generation, or `static/` of the
    catalogue when the output holds no after side. The section Pane Roots of
    `docs/protocol/mokly-comparison-panes.md:74-81` defines it.
  - **Comparable entry:** an entry that has an eligible view under the
    screen controls, as `docs/protocol/mokly-changes-serving.md:54-56` says.
    The viewer offers a comparison only for the views of such an entry.
  - **Kept document:** a document whose snapshot the generation holds under
    the rule of 2026-11-28: each view of a comparable entry, each document of
    a removed entry, and each catalogue document that a kept document
    embeds.
  - **Shared document:** a current screen or component view, at the same
    path on both sides, whose before and after documents have equal bytes.
  - **Entry detail:** the JSON data that the viewer reads for each entry. In
    release `v0.23.0` each entry has its own detail file under
    `mokly-viewer/entries/`. With entry detail version 5, a family file holds
    a parent and its variants, and a historical file holds a removed entry,
    as `docs/protocol/mokly-entry-details.md` says.
- **Background:**
  - At commit `c3e1026b3`, `side` in
    `crates/mokly-static/src/comparison_files.rs:22` copies every document,
    generated resource, and public file to each side.
  - On 2026-10-27 the user chose this rule: write a before file only when
    its bytes differ from the after file. When the before file is absent,
    the viewer reads the after document.
  - On 2026-11-28 the user chose that a build with Changes writes snapshots
    only for the kept documents. The embed walk of
    `crates/mokly-compare/src/css_documents.rs:51-87` finds the embedded
    ones. The generation holds
    only the resources of the kept documents. `mokly publish` writes no after
    side, and its after panes read the current documents under `static/`.
    `mokly build` keeps its after side. The section Comparison engine of
    `docs/protocol/mokly-changes-serving.md:52-71` states the rule. So the
    shared documents of this item are the equal views of comparable entries.
  - The status line at `docs/protocol/mokly-changes-serving.md:3` says that
    the code does not follow the rule of 2026-11-28 yet. This work needs that
    rule in the code first.
  - On 2026-11-01, `main` at `c553bd6f` built `examples/basic` with the base
    equal to `HEAD`. Each side held 631 files, and all 631 pairs were equal.
    The before side was 12,440,910 bytes: 580 view documents of 12,239,799
    bytes, 10 page and Markdown documents, and 41 resources. Under the rule
    of 2026-11-28 that build writes no snapshot, because no entry is
    comparable.
  - In the browser comparison fixture, with real changes, the rule of
    2026-10-27 removed 24.3% of the before side on 2026-10-27, when every
    view still had both sides. No measurement exists for comparable entries
    alone.
  - The design of the unmerged plan, adapted to the rule of 2026-11-28:
    - The detail marks a shared view with `sameDocument: true`, beside the
      additive optional fields `state`, `ignoredIds` and `before` of
      `docs/protocol/mokly-catalogue-serialization.md:133-135`.
    - The output of `mokly build` stores a shared document once, at its
      after address. The output of `mokly publish` stores no copy of it: its
      after root is `static/`, so the before pane reads the current document
      there. The current document carries the frame probe script, which the
      script-disabled pane does not run.
    - The before pane fetches the after document but keeps its own base
      address, so its stylesheets still load from the before side.
    - The comparison sets the flag where it already holds both documents,
      in `consume` at `crates/mokly-compare/src/comparison_consumer.rs:47`,
      so the flag adds no render. Serve and `build` copy it into the detail
      the same way.
    - A capture answers `render` with `comparison_document`, at
      `crates/mokly-compare/src/capture_generation.rs:173-176`. A test pins
      that the two reads return equal bytes, so the flag describes the
      stored bytes.
    - The generation id keeps its algorithm and hashes only the stored
      files.
    - Serve's selected generations skip a shared before document but keep
      its before closure, in `capture_side` at
      `crates/mokly-server/src/comparison_capture.rs:151`. Serve takes the
      flag from the classification, not from the captured bytes, so the
      files and the details agree.
  - The work changes three protocol texts:
    - The section Comparison engine of
      `docs/protocol/mokly-changes-serving.md:52-71`, which gives each kept
      view a before snapshot.
    - The section Pane Roots of
      `docs/protocol/mokly-comparison-panes.md:74-90`. Its loader admits only
      an address beneath the root of the pane's own side, and the before pane
      of a shared view reads the after document.
    - The detail fields of
      `docs/protocol/mokly-catalogue-serialization.md:131-135`, which gain
      `sameDocument`.
  - Equal HTML does not mean that no change shows. A stylesheet-only change
    and an Unmodified view that uses a changed component still show the old
    styles in the before pane. The browser comparison fixture had 16
    stylesheet-only views on 2026-10-27.
  - In release `v0.23.0`, `mokly publish` sends each digest once, and a
    before document that equals its after snapshot shares that digest. Under
    the rule of 2026-11-28 the output of `mokly publish` holds no after
    snapshot, and the current document differs from a snapshot by the frame
    probe script. So in that output a shared before document has no
    byte-equal twin, and skipping it saves upload bytes too.
  - On 2026-11-03, Mokly Cloud removed its reader of `review.json`. Its
    receiver reads Changes from the index.
- **Design calls:** The docs implementor agent of the branch
  `calummoore/json-optimisation-plan-4bg8` made each call on 2026-12-01,
  under the decision test, from the open questions of the unmerged plan.
  - Before resources: keep the before resources of each shared document,
    and skip only the shared document. Reason: a shared view stays a kept
    document under the rule of 2026-11-28, because a reader opens its before
    pane. The pane reads the after bytes, but it resolves the stylesheets and
    images of the document against the before side. So the rule that a
    generation holds only the resources of the kept documents, at
    `docs/protocol/mokly-changes-serving.md:58-59`, keeps them. Skipping the
    resources that only equal views use needs a resource comparison for each
    document, a Large change for the 41 resources of the example. Rewriting
    resource URLs to the after copies fails, because the viewer cannot
    rewrite URLs inside stylesheets.
  - Receiver rule: a receiver needs no new rule. The generation rule of
    2026-11-28 already writes no snapshot for a view that no reader opens,
    so every receiver must accept a generation without a snapshot for each
    view. The Mokly Cloud receiver checks only that comparison files sit
    under the generation root, in `comparison` at
    `crates/mkc-mokly-contract/src/bundle_validation.rs:104`. The work adds a
    receiver test of a shared view without a before file, as its regression
    test.
- **Problem:** A build with Changes writes a second copy of each equal view
  document of a comparable entry.
- **Impact if no action:** Each comparable entry with equal views carries
  their documents twice in the output of `mokly build`, and once more than
  needed in the upload of `mokly publish`. Large pull requests reach the
  60,000-file upload limit of `docs/protocol/mokly-upload-validation.md:52`
  sooner.
- **Root question:** How does a comparison show an unchanged view's before
  pane without a second copy of its document?
- **Options:**
  - **A.** The rule that the user chose on 2026-10-27, with the design and
    the design calls above and the answers of the three decision items.
    Effort: Large.
- **Left out:** Drop the before side of every unchanged entry. The before
  pane of an equal document still shows old styles in the cases above.
  Fewer than three approaches remain, because the user chose the rule.
- **Wider fix:** None. The rule itself removes the class of copies.
- **Previous examples:** PR #224 gave each entry detail a content id, so
  unchanged details keep their bytes.
- **Related:**
  - [equal-before-snapshot-version-guard.md](./equal-before-snapshot-version-guard.md),
    [equal-before-snapshot-reader-checks.md](./equal-before-snapshot-reader-checks.md)
    and
    [equal-before-snapshot-embedded-documents.md](./equal-before-snapshot-embedded-documents.md):
    the decision items of this work. The work waits for their answers.
  - `plans/follow-ups/unread-comparison-snapshots.md`: a rule that writes
    no snapshots for views that offer no comparison. The generation rule of
    2026-11-28 replaces it. Its open question on the Mokly Cloud receiver
    rule is now the design call above.
  - `plans/follow-ups/snapshot-resource-copies.md`: the same `side` loop,
    where the after snapshots repeat the current resource files. Decide the
    snapshot layout together.
  - [embedded-document-closures.md](./embedded-document-closures.md): the
    same embedded documents. Its problem is the selected capture of Serve,
    which keeps no embedded document.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md):
    the same copy loop, `side` in `comparison_files.rs`. That item changes
    how the loop copies each file, with bounded memory. This item changes
    which files the loop copies.
  - [duplicate-head-closure-walk.md](./duplicate-head-closure-walk.md): the
    same selected capture of Serve. The Serve design above skips a shared
    before document in `capture_side`, whose closure walk at
    `crates/mokly-server/src/comparison_capture.rs:177-181` that item
    changes.
- **Recommendation:** A, which the user chose.
- **Action:** ask the user, because the work depends on three open decision
  items, named in the Reason.

The full plan, with its design and five milestones, is in the [unmerged plan](https://github.com/mokly-ai/mokly/blob/181e44f22aef93ad4f5ce1e6c767d93ce7bf0276/plans/skip-equal-before-snapshots.md?plain=1).
