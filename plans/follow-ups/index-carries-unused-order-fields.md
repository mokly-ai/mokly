# The index carries order fields no reader uses

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from finding 19 of the review of the branch `calummoore/disallow-screen-children-sdkp`.
- **Location:** `crates/mokly-model/src/public_index.rs` (`CatalogueNode::Folder::order`, `CatalogueReadModel::tree_order`), `crates/mokly-model/src/tree_validation.rs:35`, `crates/mokly-model/src/projection.rs:97-101`, `packages/viewer/src/shell/catalogue.ts:35`, `packages/viewer/src/shell/nav_reuse.ts:19`, `packages/viewer/src/shell/data_reuse.ts:86-88`, and `docs/protocol/mokly-catalogue-tree.md` (Order).
- **Reason:** Removing the fields changes a requirement of `docs/protocol/mokly-catalogue-tree.md`, so the user decides. It is harder later, because after the first index 11 release a removal needs a new index version.

- **Terms:**
  - **`order` and `treeOrder`:** the authored child order of a folder record, from `_folder.json` or `defineFolder`. The public catalogue index copies it onto each folder node as `order`, and onto the read model's top level as `treeOrder`.
  - **Projection:** the Rust code in `crates/mokly-model/src/projection_tree.rs` that builds the public tree and sorts each folder's children, applying `order`.
- **Background:**
  - On `origin/main` before this change, a screen or component that was its folder's own page showed as an entry row in one section and as a folder row in the other. So the viewer sorted each section again with each folder's `order` and the top-level `treeOrder`, and `docs/protocol/mokly-folders.md` (Order) said the tree "carries every order so the viewer can".
  - The change that added catalogue index 10 removed that second sort: `filterHierarchy` keeps the tree's order, and the viewer's hierarchy no longer holds `order`. The projection already applies each `order` when it sorts (`projection_tree.rs:94-124`).
  - No code in `packages/`, `crates/`, or `apps/` reads a folder node's `order`. Only three reuse identity checks in the viewer compare `treeOrder`, and any change of order already changes `tree`. The Rust reader still validates both fields.
  - Mokly 0.25.0 shipped index 10. Index 11 retains both fields. Before its first release, the format rules allow a further change to use index 11. An index 10 reader already rejects index 11. The decoder ignores unknown fields (`crates/mokly-model/src/public_decode/raw.rs`).
- **Problem:** Index 11 keeps two fields whose reason is gone. Every reader validates them, and no reader uses them.
- **Impact if no action:** Each catalogue index carries and validates data that the tree already encodes, and a removal after the index 11 release needs a new version.
- **Root question:** Should the index carry the authored order beside a tree that is already in that order?
- **Options:**
  - **A.** Keep both fields as the public record of the authored order, and record that reason in `mokly-catalogue-tree.md` (Order). Effort: Small.
  - **B.** Remove `order` from folder nodes and `treeOrder` from the read model before the first index 11 release, and make the decoder reject the removed fields. The rejection is a stricter validation. Effort: Medium.
  - **C.** Remove the fields as in B, without a new rejection, so the decoder ignores them as it ignores any unknown field. Change `public_index.rs`, `catalogue_tree.rs` (`shallow` and `Debug`), `projection.rs:97-101`, `tree_validation.rs`, the generated TypeScript types, the three viewer reuse checks, the tests `section_order.test.ts:80-82`, `refresh_reuse.test.ts:141`, `tree_fixture.ts:80`, `page_evidence.test.tsx:95`, and `public_reader_tests.rs:92`, the docs `mokly-catalogue-tree.md`, `mokly-folders.md` (Order), and `mokly-catalogue.md:62`, and regenerate the fixtures with `cargo xtask mokly-fixtures`. Effort: Medium.
  - **D.** Keep the fields as in A, and remove the three `treeOrder` identity checks from the viewer. Effort: Small.
- **Left out:** Keeping the fields without a recorded reason, because D is better on every point. Sorting each section again from these fields, because every row now has one kind in both sections, so that sort repeats the projection's.
- **Wider fix:** None. The `plans` skill rule for a replaced way, which deletes the old way, already applies.
- **Previous examples:** The same change removed `hidden` and `order` from the entry node, and deleted `packages/viewer/src/registry/nav_paths.ts`, when their reasons went.
- **Recommendation:** C. It removes the unused fields while the format can still change without a new version, and it adds no stricter validation. If the fields stay, D rather than A.
- **Action:** ask the user, because C removes fields that `docs/protocol/mokly-catalogue-tree.md` requires in the public index, and no recorded decision covers that change.
