# Account inventory row gives the canonical page Back

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from review finding 8 of the branch `calummoore/adding-new-workspace-not-possible-8n58`.
- **Location:** `docs/protocol/cloud/product-mockups-account.md:15` (the `product/account/create-workspace` row) and the paragraph at `:26-50`.
- **Reason:** That branch had used both review fix rounds when the review found this, so the fix waits for its own branch.
- **Category:** Docs or spec.

- **Terms:**
  - **Canonical drawing:** the default page of a catalogue path. For `product/account/create-workspace`, it shows a new account.
- **Background:** The account mockup inventory has one row for each of its ten primary screens, with a column for the canonical content and action. Sibling pages such as `slug`, `creating` and `returning` have no row. That branch added "Back to a remembered project" to the workspace step's row. Only the sibling page `product/account/create-workspace/returning` draws Back, because a new account has no back link (`docs/protocol/cloud/product-accounts-and-roles.md`). The page has 247 lines, and the cap for protocol pages is 250.
- **Problem:** The row says the canonical drawing has Back, and no protocol page names the `returning` page.
- **Screenshot:** None, because the problem is a table cell.
- **Impact if no action:** A reader who checks the app against the inventory looks for Back on the wrong drawing.
- **Root question:** How does the account inventory stay true to the canonical drawing and still lead a reader to the drawing of Back?
- **Options:**
  - **A.** Restore the cell to "Name, slug, address preview and Create". In the paragraph at `:26-50`, beside the sentence that names the separate pages of each situation, add one sentence: `product/account/create-workspace/returning` draws Back when the device remembers a project. Cost: up to 3 lines, which fits the cap. Effort: Small.
  - **B.** Add a table of the workspace step's separate pages (`slug`, `creating`, `returning`), as the repository step has. Cost: about 8 lines, which breaks the 250-line cap. Effort: Small.
  - **C.** Name `returning` in the row's own cell. Cost: the canonical column then names another page, and the whole table pads again. Effort: Small.
  - **D.** Restore the cell and name the page nowhere. Cost: no doc mentions the drawing of Back. Effort: Small.
- **Left out:** Drawing Back on the canonical page, because a new account has no back link.
- **Wider fix:** None, because a check of the table against the drawings would test the words of a protocol page, which the `testing` skill forbids.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/workspace-step-back-can-loop.md`: its options D and E change the Back condition that A copies.
  - `plans/follow-ups/magic-link-mockups-miss-write-states.md`: it edits the same table and the same paragraph, and the page has 3 lines left under the cap.
- **Recommendation:** A. It removes the false claim and names the page within the cap.
- **Action:** fix after merge, apply A, because the review found it after both fix rounds of that branch.
