# The privacy walk keeps a second depth limit

- **Severity:** High. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 44, its wider fix: option D of its check, with the problem outside the scope that D also fixes.
- **Location:** `crates/mokly-model/src/public_privacy.rs:62-65`, in the `validate` function, `crates/mokly-model/src/readers.rs:138-151`, in the `decode_with_mode` function, `crates/mokly-model/src/bounded_json.rs:5`, the `MAX_JSON_DEPTH` constant, `crates/mokly-model/src/public_index.rs:13-47`, the `CatalogueNode` enum, `crates/mokly-model/README.md`, section "What This Crate Does", and `plans/follow-ups/receiver-read-model-validation.md`, its **Background**.
- **Reason:** On 2026-11-30 the user chose to decide every open follow-up item after the Storybook branch `calummoore/mokly-storybook-integration` merges into `main`. The recommended option deletes the 128-level depth check of the privacy walk, which `origin/main` has, and that needs the user's approval.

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
  - Both lenient readers decode the JSON with a 256-level bound,
    `MAX_JSON_DEPTH` at `bounded_json.rs:5`. Then they check the version, and
    they run the privacy walk, at `readers.rs:138-151`, in the
    `decode_with_mode` function.
  - The walk uses its own stack, with no recursion. It stops at 5,000,000
    visited values.
  - Mokly allows 64 levels of logical prop data. In tagged props, that can
    need about 192 JSON levels.
  - On 2026-11-30 the track I branch applied option B below. The walk gives the
    values under a `props`, `before`, or `after` key the 256-level bound of
    the decoder, at `public_privacy.rs:62`, in the `validate` function. The
    rest of the record keeps the 128-level bound. A detail with 63 nested
    prop objects now passes `detail_lenient`.
  - `origin/main` has the 128-level depth check of the walk.
  - The catalogue index holds its entries in a tree, at
    `crates/mokly-model/src/public_index.rs:13-47`, the `CatalogueNode` enum.
    Each folder of an entry path is a node with a `children` array, so each
    path segment adds two JSON levels.
  - The section "Segment Grammar" of `docs/protocol/mokly-paths.md` sets no
    limit on the number of segments in a path.
- **Problem:** Outside prop data, the walk still keeps its own limit of 128
  levels. The entry node of a path with 64 segments sits at level 128, and
  its fields at level 129. So `index_lenient` rejects such an index with
  `public data limit exceeded`, although Mokly writes it. The base branch has
  this problem. The rule of B also depends on the key names `props`,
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
    - Add the 63-object detail case to a `detail_lenient` test.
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
  - [mcp-index-version-gate-copy.md](./mcp-index-version-gate-copy.md): a weak link, the same lines. Its option D moves the parse and the version gate of `decode_with_mode` into one public function, beside the privacy walk that D here changes. The second fix to land adapts to the first.
  - [mcp-index-read-refuses-prop-schema-keyword.md](./mcp-index-read-refuses-prop-schema-keyword.md): a weak link. One of its reasons to leave out `readers::index_lenient` is the depth limit that D here removes.
  - [readers-keep-separate-version-gates.md](./readers-keep-separate-version-gates.md): the same function. Its option A replaces the version check of `decode_with_mode`, which runs right before the privacy walk that the options here change. Whichever item lands second keeps that order. Neither item waits for the other.
  - [entry-path-has-no-length-limit.md](./entry-path-has-no-length-limit.md): the same section. Its option B adds length limits to the section "Segment Grammar", and a limit of segments there can also settle the depth of a path here. Neither item waits for the other.
- **Recommendation:** D. One decoder limit accepts every record that Mokly
  writes, bounds the work, and needs no key names. B keeps a second limit
  whose reason is gone. The walk no longer recurses, its node limit bounds
  the work, and the decoder stops deeper input first.
- **Action:** ask the user, because D deletes the 128-level depth check of the
  privacy walk, which `origin/main` has. Only the user can approve that
  deletion.
