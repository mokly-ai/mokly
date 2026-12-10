# App list reads drop the later pages

- **Severity:** Medium (estimate). **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the follow-up for finding 10 and an outside-the-scope note of the Milestone 5 review TODO in the deleted `plans/require-the-installation.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `packages/app/src/data/workspaces.ts:18-23`, `packages/app/src/data/workspaces.ts:30-40`, `packages/app/src/data/workspaces.ts:102-111`, `packages/app/src/data/projects.ts:16-25`, `packages/app/src/data/projects.ts:122-131` and `packages/app/src/data/publications.ts:86-96`.
- **Reason:** Both options make the lists in settings and panels say where they stop at their cap, and no requirement covers that notice, so the user reviews the new requirement.
- **Checked:** 2026-10-31, at commit `f568853e`. The bug is still open. The four reads still return the first page's items only. `listEveryWorkspace` stops after 20 pages and drops the `truncated` flag.
- **Category:** Product bug.

- **Terms:**
  - **Page envelope:** The `{ items, nextCursor }` shape of every list response of the API. Lists return 50 rows by default.
  - **`followPages`:** The helper in `packages/app/src/data/publications.ts:86-96` that reads up to 20 list pages and returns the rows with a `truncated` flag.
- **Background:** The API returns every list in pages. Four reads still return only the first page's items: `listWorkspaces`, `listMembers`, `listProjects` and `listProjectGrants`. The callers cannot tell that more rows exist. `listEveryWorkspace` follows the pages through `followPages`, up to 20 pages of 50 rows. It returns the items only and drops the `truncated` flag.
- **Problem:** A reader with more than 50 workspaces, members, projects or grants sees only the first 50, and nothing says that the list stopped. A select that reads `listEveryWorkspace` also stops after 1,000 workspaces without a notice.
- **Impact if no action:** A large workspace hides members and projects in settings and panels. Each new list read copies the first-page pattern.
- **Root question:** How does every list read in the app either show all rows or say where it stopped?
- **Options:**
  - **A.** Change the four reads to follow the pages with `followPages`, and keep its `truncated` flag with the rows. Give `listEveryWorkspace` the flag too. Each caller that shows a list then says when the list stopped at the cap. The reads and their callers span about ten code files. The review graded the earlier A, which dropped the flag, Medium. Effort: Large (estimate).
  - **B.** Return the page envelope from every list read in `packages/app/src/data/`, so each caller follows the cursor or states its cap. Effort: Large.
- **Left out:** Raise the page size. It moves the limit and keeps the silence.
- **Wider fix:** B. Callers then cannot drop the cursor without a decision.
- **Previous examples:** Commit `048b6efb` fixed "Share loses screens after the first page" in the dependency upgrade. The switcher states its cap, as `plans/follow-ups/switcher-truncated-list-lacks-mockup.md` describes.
- **Related:** The list below gives the links.
  - `plans/follow-ups/reference-search-stops-at-the-cap.md`, same class for references.
  - History's first-page read, `readHistory` in `packages/app/src/data/builds.ts`: since the user's decision of 2026-12-08, History lists the publication or build that the stage shows first when its first page does not hold it. A change of that read here keeps that rule.
  - `plans/follow-ups/screens-api-reparses-index.md`, same code: it counts the page walk of `listScreens`, which option B here changes.
  - `plans/follow-ups/paged-lists-repeat-moved-rows.md`: the same helper. Its D makes `followPages` keep one row for each key, so each read that A here moves onto `followPages` names its row key.
- **Recommendation:** B. Each caller then gets the cursor and must follow it or state its cap, so no new list read can drop the later pages without a notice. The review of the installation work recommended the envelope as the wider fix.
- **Action:** decide after merge, because both options add a notice where a list in settings or a panel stops at its cap, behaviour at a boundary that no requirement covers.

The review graded the follow-up Large and recorded `048b6efb` as the earlier example.

Source: [the Milestone 5 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/require-the-installation.md?plain=1#L244-L261) of the deleted plan.
