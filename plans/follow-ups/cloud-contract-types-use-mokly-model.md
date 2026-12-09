# Cloud contract crate keeps its own Mokly types

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-19, from the post-merge section of the plan that moved Mokly Cloud into this repository (PR #350).
- **Location:** `crates/mkc-mokly-contract/` (its index, detail, and upload types) and `crates/mokly-model/`.
- **Reason:** The move kept product behaviour the same, so it did not replace the cloud's own copies of the Mokly contract types.

- **Terms:**
  - **`mkc-mokly-contract`:** the cloud crate that reads the Mokly catalogue files that a publication uploads.
  - **`mokly-model`:** the Mokly crate that owns the public catalogue formats and their readers.
- **Background:**
  - Before the move, the cloud lived in another repository and copied the Mokly contract types that it needed, with exact pins on published Mokly releases.
  - Both crates now live in one Cargo workspace, and the boundary rule lets a cloud crate depend on a Mokly crate.
  - `plans/follow-ups/receiver-read-model-validation.md` adds `mokly-model` as a dependency of `mkc-mokly-contract` for the shared content check. Both changes touch the same crate.
- **Task:** Replace each Mokly contract type that `mkc-mokly-contract` defines itself with the matching `mokly-model` type, and delete the copies. Keep every receiver test and the contract fixtures.
- **Impact if no action:** Two copies of the same formats can drift, and each Mokly format change needs a second edit in the cloud crate.
- **Needs:** Nothing.
- **Done when:** `mkc-mokly-contract` defines no Mokly format type that `mokly-model` provides, and its tests pass.
- **Related:**
  - `plans/follow-ups/receiver-buffered-decode-lint.md`: the same class. The readers of `mokly-model` build a whole JSON tree, outside the files that the lint of that item would scan.
  - `plans/follow-ups/contract-view-pairs-type.md`: the same code. Its option B builds a new type on `ViewAxes`, `Viewport` and `ColorScheme`, which this task replaces, so one branch should do both or the later one adapts.
  - `plans/follow-ups/index-parse-copies-titles.md`: the same types. Its options C and F change the strings of the contract types that this task replaces.
  - `plans/follow-ups/detail-view-match-copies.md`: its option C adds a view-axes type in `mokly-model`.
  - `plans/follow-ups/cloud-element-comments-alignment-step.md`: the same code. That task adds `documentKey` to the screen views of the index types that this task replaces (`ViewAxes` in `crates/mkc-mokly-contract/src/index_records.rs:10-15`), and it adds the views of components. Do the two in one branch, or the later one adapts.
  - `plans/follow-ups/receiver-read-model-validation.md`: the same crate. Its step 1 adds `mokly-model` as a dependency of `mkc-mokly-contract` for the content check, and this task replaces the contract types of that crate with the `mokly-model` types. Do the two in one branch, or the later one adapts.
  - `plans/follow-ups/two-decoders-for-tagged-props.md`: its option A changes the decode of tagged props in `mokly-model`, which this task makes the cloud API run on every upload.
  - `plans/follow-ups/connect-exchange-schema-copies-link-rules.md`: the same class. The OpenAPI schema of the connect exchange copies the rules of the `mokly-link` parser by hand.
  - The deleted item `crates-copy-private-rules-of-dependencies.md`: the same class, one home for each rule that two workspace crates need. Cal answered A on 2026-12-08: no rule for the class, so each copy is fixed where it is found.
  - The deleted item `connect-api-grammar-copies-link-rules.md`, fixed in PR #750 when the API moved to the exchange parser of `mokly-link`: the same class. Its option C, which PR #750 did not apply, would have moved the `moklyVersion` check of the receiver at `crates/mkc-mokly-contract/src/manifest.rs:81-82` to the shared rule, which this task owns.
