# App parity keeps values that match nothing

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/branch-status-indicator-c8mj`, review round 1, outside its scope.
- **Location:** `docs/mockups/src/_tests_/app-parity-reads.ts:95-118`.
- **Reason:** The three values come from fixtures that the branch that found it did not change.

- **Terms:**
  - **App-parity check:** The mockup tests that compare the labels that the drawings show with the labels that the app's source writes. They run in `npm run test:policy --workspace @mokly-cloud/mockups`, after `npm run mockups:build`.
  - **`interpolated`:** The list of fixture values in `app-parity-reads.ts` that a label may hold. The check cuts each value out of a drawn label before it compares the rest, and a label made only of these values counts as data (`dataLabel`).
- **Background:** A label built around a fixture value, such as a person's name, has no literal in the app's source for that value. The three values in question come from `docs/mockups/src/fixtures/product.ts` (`Alex`, the pull request author, and `GitHub Actions`, a token name) and `docs/mockups/src/fixtures/product-states.ts` (`jordan.mccallister@example.com`, `unnamedMember`). The built pages still show them, but only in text that the check does not compare, such as "Actions for GitHub Actions".
- **Problem:** On 2026-12-03 a scan of the built catalogue with `parityPages()` and `drawnLabels` from the parity tests found that `Alex`, `jordan.mccallister@example.com` and `GitHub Actions` match no compared label: 295 compared pages, 653 labels with repeats, 199 distinct label strings. A value that matches nothing can hide a later label that should have been compared whole.
- **Screenshot:** None, because the problem is in a test list, not on a screen.
- **Impact if no action:** The list grows with values whose reason is gone, and a reader cannot tell which values the check needs.
- **Root question:** Which fixture values does the app-parity check need to cut from labels?
- **Options:**
  - **A.** Delete the three values, then run the parity tests. Cost: a later drawing that puts one of them in a compared label fails the check until the value comes back. Effort: Small.
  - **B.** Option A, and make the check fail when a value in `interpolated` matches no compared label. Cost: a new check in the gate, which needs the user's approval. Effort: Small.
- **Left out:** Leaving the values: their only reason is gone.
- **Wider fix:** B, which is blocked until the user approves a new gate check. When A closes this item, record B as its own item if the user wants it.
- **Previous examples:** Commit `64f41d1ef` on the same branch deleted the publication day from this list after the pill stopped showing a date.
- **Related:** `plans/follow-ups/parity-skips-pane-facts-and-links.md`: the same file. If its option widens the comparison, a deleted value can be needed again.
- **Recommendation:** A. It removes the stale values without a new gate check.
- **Action:** fix after merge, apply A, because the values come from fixtures outside the branch that found it.
