# Share typed parent and counterpart mappings

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #199 and its completed Rust rebuild plan, two problems outside a comparison review. The records were consolidated on 2026-11-01.
- **Location:** `crates/mokly-compare/src/projection_context.rs:25-38`, `crates/mokly-compare/src/review_projection.rs:75-90`, `crates/mokly-compare/src/move_types.rs:65-82` (`Pairing::paths`), and `crates/mokly-compare/src/lookup.rs:109` and `:130`.
- **Reason:** The review found repeated mappings outside its change. One later branch can give both relationships the same typed owner.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Lookup:** the kind-aware branch-point lookup in `crates/mokly-compare/src/lookup.rs`, fenced to one accepted generation.
  - **Counterpart:** the base path of a current component entry after accepted moves.
  - **Pairing::paths:** a map from lowercase base paths to current paths without an entry kind, at `crates/mokly-compare/src/move_types.rs:65-82`.
- **Background:** The Rust core rebuild, #199, commit `d935e6a66` of 2026-10-25, indexed Lookup and built the projection's other references on it, in `crates/mokly-compare/src/projection_reference.rs:78-105`. `Lookup::counterpart` at `lookup.rs:109` proves a component's base spelling from accepted moves and base entries. `Lookup::parent` at `lookup.rs:130` resolves a variant's parent with explicit side and role checks.
- **Problem:** `Context::new` at `projection_context.rs:25-38` builds its own counterparts map from the pairing entries whose two sides are components. `review_projection.rs:75-90` attaches each variant through `Pairing::paths` and tries the current parent, the mapped parent and the base parent in turn. Both repeat relationships that `Lookup::counterpart` and `Lookup::parent` already answer with their kind and side checks.
- **Impact if no action:** The projection and Lookup can disagree about a moved component. A path shared by two entry kinds can attach a variant to the wrong parent.
- **Root question:** Which single typed owner should provide each entry's parent and counterpart to both consumers?
- **Options:**
  - **A.** Keep the separate maps. Document why the component projection has its own map and why variant lookup uses its fallback order. Effort: Small.
  - **B.** Build component counterparts through Lookup::counterpart and attach variants through Lookup::parent. Effort: Medium.
  - **C.** Store typed parents and counterparts once in the pairing result. Let Lookup and both projections read them. Effort: Medium.
- **Left out:** Deleting the component map without a replacement loses moved-component references. Matching variant parents by path text alone keeps the kind-less guess that causes the problem.
- **Wider fix:** C. One typed record removes both repeated mappings and keeps both consumers on the same source.
- **Previous examples:** The Rust core rebuild, #199, commit `d935e6a66`, moved the projection's other references to Lookup. `crates/mokly-compare/src/projection_reference.rs:78-105` resolves them through `Lookup::entry` and `Lookup::reference`.
- **Related:**
  - [removed-variant-reused-path-affected.md](./removed-variant-reused-path-affected.md): the same code and the same class, a parent found by path text alone. `Context::new` in `crates/mokly-compare/src/projection_context.rs` builds the counterparts map of this item. It also builds one metadata map that merges both sides by path. When a current entry reuses the path of a removed variant, that map loses the base parent of the variant. Option C there builds on C here. It reads that parent from the typed parents that C here stores.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option C reads the counterpart map of `Context::new`, and its option B needs that map at the view comparison. Neither item waits for the other.
  - [shown-view-rule-has-two-copies.md](./shown-view-rule-has-two-copies.md): a weak link, the same file at other lines: its option D changes `Context::shown_view` at `crates/mokly-compare/src/projection_context.rs:101-117`, or the decision that reads it, and C here changes `Context::new` at `:25-38`.
  - [enclosing-component-rows-borrow-other-uses.md](./enclosing-component-rows-borrow-other-uses.md): a weak link. Its option D changes the destination rule of `References::affected` at `crates/mokly-compare/src/projection_reference.rs:45-75`. That function reads the variant's parent from `variant_of` itself, at `:58-64`, and so repeats `Lookup::parent` at `crates/mokly-compare/src/lookup.rs:130-154`, which is the class of this item. No option here changes `References::affected`. Neither item waits for the other.
- **Recommendation:** C. One typed pairing record gives Lookup and the projections the same parent and counterpart answers.
- **Action:** fix after merge, apply C, because both repeated mappings lie outside the review that found them. One branch applies the shared fix for both relationships.

The component and variant records each used A for keeping a separate map, B for reusing Lookup, and C for shared typed pairing data. Both first recommended B. Their letters retain those meanings in this combined record.

Historical source 1: [record at its source commit](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5073).

Historical source 2: [record at its source commit](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5075).
