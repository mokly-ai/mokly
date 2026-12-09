# Agent refusals missing from the refusal spec

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, the review of Milestone 48.
- **Location:** `docs/mockups/src/_tests_/product-refusals.spec.ts`.
- **Reason:** The table predates this branch, and Milestone 47 added the first Agent tab refusals.

- **Terms:**
  - **Write-failure fragment:** the registered mockup part that draws a refused write: the cause above the control, then Details.
- **Background:** `product-refusals.spec.ts` says that its table lists every page that draws the write-failure fragment, and it checks those pages in a browser.
- **Problem:** The table holds none of the Agent tab's refusals: the four refusals of Open pull request under `agent/pull-request` and the limit refusal `agent/paused/limit`.
- **Impact if no action:** The browser checks of the fragment do not run on these drawings, and the table's own claim is wrong.
- **Root question:** How does the refusal spec reach every drawing of the fragment?
- **Options:**
  - **A.** Add the five Agent tab pages to the table. Effort: Small.
  - **B.** Build the table from the drawings that record a use of the registered fragment, so that no page is missed. Effort: Small.
- **Left out:** None.
- **Wider fix:** B, because a new refusal page then joins the spec by itself.
- **Previous examples:** None found.
- **Recommendation:** B.
- **Action:** fix after merge, apply B, because the spec is on `origin/main` and outside this branch's drawings.
