# The labelWaits comment sits above the reading prop

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch `calummoore/determining-mock-path-mfid`, round 3 review, finding 19, "The `labelWaits` comment now sits above `reading`". Its finding check added options B and C and kept the recommendation A.
- **Location:** `docs/mockups/src/components/input.tsx:81-97`, the `propSchema` of the registered `design/input`.
- **Reason:** The review of the branch used both of its fix rounds, and the user has not approved a third.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **`design/input`:** the registered text field wrapper of the cloud mockups, in `docs/mockups/src/components/input.tsx`. Its `propSchema` lists the props, and a JSDoc comment above a property describes that property.
- **Background:**
  - Commit `c8ee36dc8` added the `reading` prop, for the loader that Config path shows while the step reads the found config paths.
  - Three props of the schema have their text as a JSDoc comment directly above the property: `waiting` at `:74-80`, `labelWaits` and `reading`. No `propSchema` under `docs/mockups/src/components` uses the JSON Schema `description` keyword.
- **Problem:** The commit put `reading` and its comment between the `labelWaits` comment, at `:81-85`, and the `labelWaits` property, at `:92-97`. So two comments stand in a row above `reading` at `:91`, and `labelWaits` has none. TypeScript takes the last of the two blocks for `reading`.
- **Impact if no action:** An editor shows no text for `labelWaits`, and its text sits above the wrong property, where a reader of the code takes it for a description of `reading`.
- **Root question:** How does each prop of the registration keep its own comment?
- **Options:**
  - **A.** Move `reading` and its comment, `:86-91`, above the `labelWaits` comment. Effort: Small.
  - **B.** Move the `waiting`, `labelWaits` and `reading` texts into the JSON Schema `description` keyword of each property, so that a text cannot come apart from its property. `docs/protocol/mokly-entry-props.md` allows `description` as an annotation, but no other registration uses it, and the texts then leave the editor's hover. Effort: Small.
  - **C.** Add a lint rule that rejects two JSDoc blocks in a row, or a JSDoc block with no property under it. It needs a new rule under `scripts/eslint/` or a new dependency, and a new lint needs the user's approval. Effort: Medium.
- **Left out:** Change nothing. It fails the goal.
- **Wider fix:** None. B prevents the class in one registration only. C detects the class, but this is the only known case, and a new lint needs the user's approval.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/config-path-loader-restarts-its-turn.md`: the same file. Its fix changes the spinner slot in `input.tsx`. The two fixes do not conflict, and one commit can apply both.
- **Recommendation:** A. It is the smallest fix, and it follows the style of the other registrations.
- **Action:** fix after merge, apply A, because the review of the branch used both of its fix rounds and the user has not approved a third.
