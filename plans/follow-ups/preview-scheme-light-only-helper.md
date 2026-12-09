# The light-only preview rule has three copies

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, review item 3.
- **Location:** `packages/viewer/src/shell/store_initial.ts:38-43`, `packages/viewer/src/shell/store_filters.ts:42-45`, `packages/viewer/src/shell/store_actions.ts:150-154`.
- **Reason:** The helper waits for the answer to `plans/follow-ups/standalone-linked-scheme-carries-over.md`, whose option B rewrites the same code.

- **Terms:**
  - **Light-only catalogue:** a catalogue with no dark views, where `catalogue.hasDarkFragments` is false.
  - **Preview scheme:** the Light or Dark scheme of a view that shows one scheme, held as `selection.colorScheme`.
- **Background:** `docs/protocol/mokly-viewer-appearance.md` requires that a light-only catalogue's preview selection normalizes to Light. Three writers of the selection apply this rule: the first shell state, standalone route installation, and `selectColorScheme`. `packages/viewer/tests/shell_state_regressions.test.ts` covers the first two with a dark route in a light-only catalogue.
- **Problem:** The rule has three copies. A new writer of the preview scheme can skip it.
- **Impact if no action:** A later writer can let Dark reach a light-only catalogue's selection. The shell root then states Dark previews that the catalogue does not have.
- **Root question:** How do the code and the suite keep the preview selection of a light-only catalogue on Light, whatever input names Dark?
- **Options:**
  - **A.** Keep the three copies and the existing tests. Effort: Small.
  - **B.** Move the rule into one helper that the three writers call. Test the helper and one route case. Effort: Small.
  - **C.** Do B, but test it only through the writers, with the existing cases. Effort: Small.
- **Left out:** Normalize at each reader of the selection: it touches every reader, embedded roots included, and B removes the same case with one helper.
- **Wider fix:** C. One helper that every writer calls removes a writer that skips the rule.
- **Previous examples:** `selectColorScheme` held the rule on `origin/main`. The branch added the second and the third copy.
- **Related:**
  - `plans/follow-ups/standalone-linked-scheme-carries-over.md`, the same code. Under its option B, put the rule inside its one derivation.
- **Recommendation:** C. It leaves one copy of the rule, and its tests go through the writers.
- **Action:** decide after merge, because the place of the helper depends on the answer to the linked item.
