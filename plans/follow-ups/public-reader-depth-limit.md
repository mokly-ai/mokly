# The privacy walk keeps a second depth limit

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 44, its wider fix: option D of its check, with the problem outside the scope that D also fixes.
- **Location:** `crates/mokly-model/src/public_privacy.rs:62-65`, in the `validate` function, `crates/mokly-model/src/readers.rs:142-164`, in the `payload` function, `crates/mokly-model/src/bounded_json.rs:5`, the `MAX_JSON_DEPTH` constant, `crates/mokly-model/src/public_index.rs:13-43`, the `CatalogueNode` enum, `crates/mokly-model/README.md`, section "What This Crate Does", `crates/mokly-model/src/_tests_/reader_privacy_tests.rs:134` and `:161`, and `plans/follow-ups/receiver-read-model-validation.md`, its **Background**.
- **Reason:** The recommended option deletes the 128-level depth check of the privacy walk, which `origin/main` has, and that needs the user's approval.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Lenient readers:** `readers::index_lenient` and `readers::detail_lenient`
    in `crates/mokly-model/src/readers.rs`. They read a public catalogue
    index or entry detail for a receiver, and they accept additive fields.
  - **Privacy walk:** the walk of the original JSON in
    `crates/mokly-model/src/public_privacy.rs`. It rejects private fields and
    unsafe paths before the lenient readers decode a record.
  - **Tagged props:** the JSON form of recorded prop data. It wraps each
    value with its type, so each object level takes three JSON levels.
- **Background:**
  - On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. That branch merged on 2026-12-03 as `e7631becf` (#664), so that wait is over.
  - Both lenient readers decode the JSON with a 256-level bound,
    `MAX_JSON_DEPTH` at `bounded_json.rs:5`. Then they check the version, and
    they run the privacy walk, at `readers.rs:160-162`, in the
    `payload` function.
  - The walk uses its own stack, with no recursion. It stops at 5,000,000
    visited values.
  - Mokly allows 64 levels of logical prop data. In tagged props, that can
    need about 192 JSON levels.
  - On 2026-11-30 the branch of the **Added** line applied option B below, and
    commit `e7631becf` (#664) brought it to `origin/main` on 2026-12-03. The walk gives the
    values under a `props`, `before`, or `after` key the 256-level bound of
    the decoder, at `public_privacy.rs:62`, in the `validate` function. The
    rest of the record keeps the 128-level bound. A detail with 63 nested
    prop objects now passes `detail_lenient`.
  - `origin/main` has the 128-level depth check of the walk.
  - The test `lenient_detail_rejects_a_non_data_node_past_depth_128` at
    `crates/mokly-model/src/_tests_/reader_privacy_tests.rs:161` checks that
    check. It nests a non-data field `later` 128 arrays deep in a detail, and
    it expects `ContractViolation::PublicDataLimit` from `detail_lenient`. An
    option that removes the 128-level check must rewrite this test, for
    example to a depth past the 256-level decoder bound, or remove it.
  - The catalogue index holds its entries in a tree, at
    `crates/mokly-model/src/public_index.rs:13-43`, the `CatalogueNode` enum.
    Each folder of an entry path is a node with a `children` array, so each
    path segment adds two JSON levels.
  - The section "Segment Grammar" of `docs/protocol/mokly-paths.md` sets no
    limit on the number of segments in a path.
- **Problem:** Outside prop data, the walk still keeps its own limit of 128
  levels. The entry node of a path with 64 segments sits at level 128, and
  its fields at level 129. So `index_lenient` rejects such an index with
  `public data limit exceeded`, although Mokly writes it. `origin/main` has
  this problem since `e7631becf` (#664, 2026-12-03), which brought the check
  at `public_privacy.rs:62` to it. The rule of B also depends on the key names `props`,
  `before`, and `after`.
- **Impact if no action:** A receiver that uses the lenient index reader
  rejects a valid catalogue with a deep folder tree. The planned Mokly Cloud
  receiver would reject such uploads.
- **Root question:** How does the lenient reader limit its work without
  rejecting a record that Mokly writes?
- **Options:**
  - **A.** Apply the larger JSON limit to the whole privacy walk. This also
    allows deeper unrelated fields. Effort: Small.
  - **B.** Give the authored prop data of the walk the depth budget of the
    tagged JSON. Keep the existing bound for the rest of the record. Read
    the same generated detail through `detail_lenient` in a test. The
    branch applied B on 2026-11-30. Effort: Small.
  - **C.** Let the typed prop decoding count the prop depth as it reads the
    known prop fields. Keep the original JSON walk for the privacy checks on
    unknown fields. This changes the traversal of the reader. Effort: Medium.
  - **D.** Make the 256-level limit of `bounded_json` the only depth limit of
    both reader modes:
    - Remove the depth check of the walk. Keep its node limit and its privacy
      rules.
    - Keep the 63-object detail case of `detail_lenient`. Option B added it
      as the test `lenient_detail_reads_sixty_three_nested_prop_objects` at
      `crates/mokly-model/src/_tests_/reader_privacy_tests.rs:134`.
    - Replace the depth text in `crates/mokly-model/README.md`, section
      "What This Crate Does", and in the **Background** of
      `plans/follow-ups/receiver-read-model-validation.md`.
    - The walk no longer recurses, and its node limit bounds the work.
    - Effort: Small.
- **Left out:**
  - Reduce the supported prop depth. It drops values that the prop contract
    allows.
  - Use a shallower tagged format, or change the writer or the cloud
    receiver. Each one fails the goal for records that Mokly already writes.
- **Wider fix:** D. One decoder limit accepts every record that Mokly writes,
  and it bounds the work.
- **Previous examples:** Commit `104123bb7` gave stored render metadata a
  larger JSON depth budget for tagged values.
- **Related:**
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    plans the Mokly Cloud check of uploads with the lenient readers. Its text
    names the depth limits of the walk, which D changes.
  - [storybook-merge-small-costs.md](./storybook-merge-small-costs.md): a weak
    link, the same file. Its option A adds a `from_str` variant to
    `bounded_json`, which must keep the 256-level limit that D here makes the
    only depth limit of both reader modes. Neither item waits for the other.
  - The deleted item `instance-tree-recurses-per-owner-level.md` recorded the same class in the viewer: the Components tab built its instance tree with one nested call for each owner level. The element inspection change, #808, closed it, because the Layers tree that replaced that tab builds its links in typed arrays and walks its rows with its own stack, in `packages/viewer/src/shell/layers_rows.ts`.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same passage. Every option there moves the depth text at `crates/mokly-model/README.md:143`, which D here replaces. Its options A, B and C move it into a sibling page, and its D moves the depth limit of the privacy walk into a doc comment. The branch that lands second edits the moved sentence. Neither item waits for the other.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md): the same file under its option B. That item replaces the private error helper of `crates/mokly-model/src/public_privacy.rs`, in the file whose `validate` function this item edits. The branch that lands second adapts. Neither item waits for the other.
  - [upload-misses-family-files.md](./upload-misses-family-files.md): the same code. That item reads each upload with `readers::index_lenient`, so the 128-level limit of the walk applies to those reads too, as it does for the receiver item above. Neither item waits for the other.
  - [readers-keep-separate-version-gates.md](./readers-keep-separate-version-gates.md): the same function. Its option A replaces the version check of `payload`, which runs right before the privacy walk that the options here change. Whichever item lands second keeps that order. Neither item waits for the other.
  - [mcp-index-version-gate-copy.md](./mcp-index-version-gate-copy.md): a weak link, the same lines. Its option D moves the parse and the version gate of `payload` into one public function, beside the privacy walk that D here changes. The second fix to land adapts to the first.
  - [mcp-index-read-refuses-prop-schema-keyword.md](./mcp-index-read-refuses-prop-schema-keyword.md): a weak link. One of its reasons to leave out `readers::index_lenient` is the depth limit that D here removes.
  - [entry-path-has-no-length-limit.md](./entry-path-has-no-length-limit.md): the same section. Its option B adds length limits to the section "Segment Grammar", and a limit of segments there can also settle the depth of a path here. Neither item waits for the other.
- **Recommendation:** D. One decoder limit accepts every record that Mokly
  writes, bounds the work, and needs no key names. B keeps a second limit
  whose reason is gone. The walk no longer recurses, its node limit bounds
  the work, and the decoder stops deeper input first.
- **Action:** decide after merge, because D deletes the 128-level depth check of
  the privacy walk, functionality on `origin/main` that only the user can
  approve deleting.
