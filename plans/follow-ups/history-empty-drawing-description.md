# History's empty drawing describes another state

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the branch `calummoore/branch-status-indicator-c8mj`, the check of review finding 11, outside its scope.
- **Location:** `docs/mockups/src/entries/product/viewer/history.mockup.tsx:47-52`.
- **Reason:** The description is the same on `origin/main`.

- **Terms:**
  - **Drawing:** a page of the mockup catalogue under `docs/mockups`, which the product follows.
  - **History:** the viewer panel that lists the open reference's publications and builds.
  - **Pinned row:** the row that History lists first for the entry that the stage shows, when History's page does not hold it.
- **Background:** The drawing `product/viewer/history/empty` draws History's empty state, No earlier publications with Choose another branch. Its description says "the branch has published once, so there is nothing earlier". The app draws the empty state only when History's page has no entries and nothing is pinned (`packages/app/src/viewer/panels/history.tsx`, the check before `StateMessage`; the pin rule is `readHistory` in `packages/app/src/data/builds.ts`).
- **Problem:** The app draws a branch that has published once as one Current publication row, not as the empty state. So the description names a state that the drawing does not show.
- **Screenshot:** None, because the problem is in a description text.
- **Impact if no action:** A reviewer of the drawings expects the empty state where the app draws one row.
- **Root question:** What does the empty History drawing say that it shows?
- **Options:**
  - **A.** Describe the state that the app reaches: a reference that has no publication and no build, so History has no entry to list or pin. Cost: none beyond the text. Effort: Small.
- **Left out:** Only one approach is real, because the description either matches the app or stays wrong.
- **Wider fix:** None, because one text is wrong and no rule or check reads descriptions.
- **Previous examples:** None found.
- **Recommendation:** A. The description then names the state that the drawing and the app show.
- **Action:** fix after merge, apply A, because the description is on `origin/main`.
