# Inventory test title repeats the page count

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from review finding 7 of the branch `calummoore/adding-new-workspace-not-possible-8n58`.
- **Location:** `docs/mockups/src/_tests_/product.test.ts:90` (the title) and `:113` (`assert.equal(rendered / 4, 302)`).
- **Reason:** That branch had used both review fix rounds when the review found this, so the fix waits for its own branch.
- **Category:** Test.

- **Terms:**
  - **Inventory page:** one product page of the cloud mockup catalogue under `docs/mockups`, as `docs/mockups/src/_tests_/product-inventory.ts` declares them.
- **Background:** One cloud mockup test renders every inventory page at both widths and both colour schemes, then checks the number of pages. That branch added `product/account/create-workspace/returning` and changed the assertion to 296. Its title still said 295. The live presence branch added seven pages and set both numbers to 302 and then to 303, in its commits `0f77a19f2` and `54f6bb057`, so the two agreed again. The merge with element inspection also drops the private comparison overlay drawing. The title and assertion now give 302 pages.
- **Problem:** The test title and the assertion each hold the page count, "all 302 inventory pages", so each new page needs two edits. When the workspace creation branch missed one, the title said 295 while the assertion said 296.
- **Impact if no action:** A later inventory edit can leave the test report with an incorrect count.
- **Root question:** How does the test name stay true when the number of inventory pages changes?
- **Options:**
  - **A.** Update both numbers whenever the count changes. Cost: each change still needs two edits. Effort: Small.
  - **B.** Remove the number from the title, for example "every inventory page renders both widths and schemes with its stable identity". The assertion keeps the literal count. Cost: the title no longer shows the count. Effort: Small.
  - **C.** Keep the count in one constant used by the title and the assertion. Cost: the test name still changes with each new page, so a saved name pattern stops matching. Effort: Small.
- **Left out:** A title built from `inventoryPages().length`, because a saved name pattern then matches no test after each new page. A lint for counts in titles, because this is the only such title.
- **Wider fix:** B, because only B gives a name that never changes.
- **Previous examples:** Commits `895ad2d1c`, `6d4f4f6cf`, `1a5d2b241`, `9ef0cdec7`, `0f77a19f2` and `54f6bb057` each edited both numbers by hand.
- **Recommendation:** B. It keeps one copy of the count and a name that never changes.
- **Action:** fix after merge, apply B, because the review found it after both fix rounds of that branch.
