# Builds write snapshots that no reader opens

- **Severity:** Medium. **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from decision 2 of the closed "Index and Ownership
  File Sizes" workspace, the proposed fifth decision and an outside-scope
  note of the closed "dedup 4" workspace, all of 2026-10-27.
- **Location:** `crates/mokly-static/src/comparison_files.rs:22` (`side`),
  `crates/mokly-static/src/comparison_output.rs:18` (`append`),
  `crates/mokly-compare/src/projection_index.rs:51`,
  `docs/protocol/mokly-changes-serving.md:50-52` (Comparison engine), and
  `docs/protocol/mokly-export-delivery.md:169`.
- **Reason:** The fix changes the snapshot rule of two protocol pages, and
  the user has not chosen an option.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Comparison generation:** the directory
    `mokly-viewer/diffs/generations/{generation}/` that a build with Changes
    writes. It holds `snapshots/before/` and `snapshots/after/`.
  - **Comparable entry:** a current screen or component that the viewer can
    compare, under `docs/protocol/mokly-changes-controls.md`. An index view
    or the entry detail marks it eligible.
  - **Ownership marker:** the file `.mokly-export-artifact`, which lists
    every output file with its path, SHA-256 digest, and size.
- **Background:**
  - `side` in `crates/mokly-static/src/comparison_files.rs:22` writes every
    document, generated resource, and public file to both sides. The
    protocol pages above require the snapshots of both sides.
  - The viewer fetches a snapshot only for an eligible view and for the
    base side of a removed entry. An eligible view offers Side by side,
    Overlay, or Difference. With Both viewports selected, one eligible view
    makes the whole comparison eligible.
  - Only screen and component views have comparison panes. A pane can
    still load another catalogue document of any kind, which it embeds
    through `iframe`, `object`, or `embed`.
    `crates/mokly-graph/tests/url_tests.rs:91`
    (`embedded_catalogue_documents_have_the_same_bytes_and_digest_as_their_views`)
    tests that input with `iframe` only.
  - On 2026-11-01, `main` at `c553bd6f` built `examples/basic` with the
    base equal to `HEAD`. No view of 580 was comparable. The build still
    wrote 1,262 snapshot files: 1,180 documents of 24,621,400 bytes and 82
    resources. The whole output was 2,383 files and 56,728,211 bytes.
  - Snapshot documents lack the frame probe script of the current documents,
    so the after side is unique content. `mokly publish` uploads it, and
    Mokly Cloud stores it. Until #629 merged on 2026-11-30, `build` held the
    whole output in memory before it wrote the files. Now `build` writes each
    file to its private stage as it makes it, as
    `docs/protocol/mokly-export.md:128-140` says.
  - In the browser comparison fixture, 19 of 32 entries were comparable on
    2026-10-27. Writing only comparable entries saved 30,464 bytes there.
    The browser comparison fixture is the catalogue that
    `tests/helpers/comparison_catalogue.ts` writes for the browser specs.
  - Serve captures only the entry that a reviewer selects, so Serve has no
    such waste. Its selected generations already miss embedded documents,
    as [embedded-document-closures.md](./embedded-document-closures.md)
    says.
  - Options B and C need Mokly Cloud to accept a comparison generation
    without a snapshot for each view. On 2026-10-27 Mokly Cloud rejected an
    upload when a compared view lacked a snapshot document. On 2026-11-03,
    Mokly Cloud removed its `review.json` reader in commit `908484d2` of
    `mokly-ai/mokly-cloud`. Its receiver now reads Changes from the index.
    The deleted item
    [`cloud-without-review-json.md`](https://github.com/mokly-ai/mokly/blob/be242a628db21c24212b105c5a1f7277de2e8a29/plans/follow-ups/cloud-without-review-json.md?plain=1)
    tracked that Cloud work.
  - The cloud receiver, now in this repository, accepts a generation without
    a snapshot for each view. It checks only that comparison files sit under
    the generation root, in
    `crates/mkc-mokly-contract/src/bundle_validation.rs:104-141`.
- **Problem:** A build with Changes writes both snapshot sides of every
  view, also of views that offer no comparison.
- **Impact if no action:** In the example, unread snapshots are 44% of the
  output bytes and 53% of its files. Large catalogues reach the 60,000-file
  upload limit of `docs/protocol/mokly-upload-validation.md` sooner.
- **Root question:** Which snapshot files must a build write so that every
  comparison that a host can open still loads?
- **Options:**
  - **A.** Change nothing. A deployment that needs no Changes builds with
    `--no-changes`, which removes the Changes view. Effort: Small.
  - **B.** Write snapshot documents only for every view of a comparable
    entry and for removed entries. Also keep each catalogue document that a
    kept document embeds, on the same side and transitively. Keep every
    snapshot resource. Update the generation rule of the two protocol pages.
    Without a list of embedded documents, a catalogue that embeds one keeps
    every document. Effort: Medium (estimate).
  - **C.** B, and write only the resources that the kept documents use.
    Effort: Large (estimate).
- **Left out:** Decide eligibility in the viewer only. The writer already
  computes `eligible` for each view, in
  `crates/mokly-compare/src/projection_index.rs:51`.
- **Wider fix:** C. Then the generation holds only files that a reader
  can open.
- **Previous examples:** PR #220 stopped `build` from rendering the head
  five times, another case of work that no reader used.
- **Related:**
  - [skip-equal-before-snapshots.md](./skip-equal-before-snapshots.md):
    inside comparable entries it still removes equal before documents. The
    two rules work together. Its open decision on the Mokly Cloud receiver
    rule covers the same missing snapshot documents.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): the after
    side also repeats the current resource files.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C records the embedded documents that options B and C keep.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same copy loop in `side`, which copies fewer payloads when a build writes
    fewer snapshot files.
- **Recommendation:** B. It removes the largest unread part for the least
  code, and the resources that it keeps are 130,210 bytes for each side
  here.
- **Action:** ask the user, because option B changes the generation rule of
  `docs/protocol/mokly-changes-serving.md` and
  `docs/protocol/mokly-export-delivery.md`.
