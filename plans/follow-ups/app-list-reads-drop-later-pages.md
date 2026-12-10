# App list reads drop the later pages

- **Severity:** Medium (estimate). **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from the follow-up for finding 10 and an outside-the-scope note of the Milestone 5 review TODO in the deleted `plans/require-the-installation.md`, on the branch `calummoore/plans-skill-update`. Updated on 2026-12-10 on the branch `calummoore/agents-panel-m12-session-screens-nx6b`, from finding 2661 of its review round 1 and a problem outside its scope: the reference lookups of the base viewer.
- **Location:** `packages/app/src/data/workspaces.ts:18-23`, `packages/app/src/data/workspaces.ts:30-40`, `packages/app/src/data/workspaces.ts:102-111`, `packages/app/src/data/projects.ts:16-25`, `packages/app/src/data/projects.ts:122-131`, `packages/app/src/data/tokens.ts:11-19` and `packages/app/src/data/publications.ts:87-97`. The reference lookups: `readReferenceRow` in `packages/app/src/data/publications.ts:144-163`, the pull request list of the route in `packages/app/src/screens/app/viewer-route.tsx:62-67`, the branch alias `referenceRow` in `packages/app/src/viewer/entry.ts:112-131` with its call at `:216-220`, and the poll of the latest publication at `packages/app/src/viewer/latest.ts:26`. The branch-filtered helper `newestReadyPublication` at `packages/app/src/data/publications.ts:165-184`.
- **Reason:** The problem predates the branches that found it, and the wider fix changes every list read of the app and its callers, which is the work of its own branch.
- **Checked:** 2026-10-31, at commit `f568853e`. The bug is still open. The four reads still return the first page's items only. `listEveryWorkspace` stops after 20 pages and drops the `truncated` flag.
- **Category:** Product bug.

- **Terms:**
  - **Page envelope:** The `{ items, nextCursor }` shape of every list response of the API. Lists return 50 rows by default.
  - **`followPages`:** The helper in `packages/app/src/data/publications.ts:87-97` that reads up to 20 list pages and returns the rows with a `truncated` flag.
- **Background:**
  - The API returns every list in pages. Four reads still return only the first page's items: `listWorkspaces`, `listMembers`, `listProjects` and `listProjectGrants`. `listTokens` (`tokens.ts:11-19`) does the same. The callers cannot tell that more rows exist. `listEveryWorkspace` follows the pages through `followPages`, up to 20 pages of 50 rows. It returns the items only and drops the `truncated` flag.
  - `readReferenceRow` (`publications.ts:144-163`) looks for one branch or pull request row in the reference lists, and stops after `referencePageLimit`, 20 pages of 50 rows, so after 1,000 rows. It returns `undefined` past that cap, the same answer as for a name that does not exist.
  - The branch and pull request alias of the base viewer, the address of a branch or a pull request that opens its newest ready publication, is `referenceRow` in `entry.ts:112-131`. A branch alias uses `readReferenceRow`. A pull request alias takes its row from the route's `everyPullRequest` list (`viewer-route.tsx:62-67`), which has the same cap of 20 pages. At `entry.ts:216-220`, a row with a `latestPublicationId` redirects to that publication. A row past the cap reads as absent, so the stage shows the card of a reference without a ready publication, although a ready publication exists. Reloading gives the same card while the row stays past the cap.
  - The poll of the latest publication, `readLatestPublication` at `latest.ts:26`, uses it too. Past the cap it offers no **View latest**.
  - The agent stage, the stage of an agent branch's address, reads its branch row with `readReferenceRow` and no cap (`entry.ts:184-185`). Since commit `eb04422a2` of 2026-12-09 it finds the newest ready publication of the agent branch and of its start branch with `newestReadyPublication` (`publications.ts:165-184`, called at `entry.ts:176-177`). The helper reads `GET /v1/projects/{projectId}/publications` with the `branch` filter, follows the cursor across every page, and returns the first ready row with a catalogue URL. It adds no cap. The API also accepts a `pullRequest` filter on that read.
  - So the way for the base callers is that helper: the alias and the poll take the newest ready publication of the named branch from it, and a pull request alias uses the same read with the `pullRequest` filter. The alias still needs the row of a reference without a ready publication, for its build and failure card.
- **Problem:** A reader with more than 50 workspaces, members, projects or grants sees only the first 50, and nothing says that the list stopped. A select that reads `listEveryWorkspace` also stops after 1,000 workspaces without a notice. A branch or pull request alias past the first 1,000 reference rows opens the wrong card, and its poll offers no newer publication.
- **Impact if no action:** A large workspace hides members and projects in settings and panels. Each new list read copies the first-page pattern.
- **Root question:** How does every list read and reference lookup in the app either use all rows or say where it stopped?
- **Options:**
  - **A.** Change the four reads to follow the pages with `followPages`, and keep its `truncated` flag with the rows. Give `listEveryWorkspace` the flag too. Each caller that shows a list then says when the list stopped at the cap. The reads and their callers span about ten code files. The review graded the earlier A, which dropped the flag, Medium. Effort: Large (estimate).
  - **B.** Return the page envelope from every list read in `packages/app/src/data/`, so each caller follows the cursor or states its cap. Effort: Large.
  - A and B both move the alias and the poll of the reference lookups to `newestReadyPublication`, with the `pullRequest` filter for a pull request. They keep the row read only for the card of a reference without a ready publication. That part alone is Medium.
- **Left out:** Raise the page size. It moves the limit and keeps the silence.
- **Wider fix:** B. Callers then cannot drop the cursor without a decision.
- **Previous examples:** Commit `048b6efb` of the former repository `mokly-ai/mokly-cloud`, of 2026-09-18, made the two reference lists return the page envelope, because a caller handed only the items cannot tell a complete list from the first page of one. The switcher states its cap, as `plans/follow-ups/switcher-truncated-list-lacks-mockup.md` describes.
- **Related:** The list below gives the links.
  - `plans/follow-ups/reference-search-stops-at-the-cap.md`, same class for references.
  - `plans/follow-ups/latest-publication-poll-extends-idle-sessions.md`: the same poll, `latest.ts`. A and B move its read to `newestReadyPublication`, and that item changes how often the poll reads. Neither answer depends on the other.
  - `plans/follow-ups/paged-lists-repeat-moved-rows.md`: the same helper. Its D makes `followPages` keep one row for each key, so each read that A here moves onto `followPages` names its row key.
  - `plans/follow-ups/publication-view-latest-press-untested.md`: the same poll. Its test of **View latest** on an ordinary publication also covers the read of the poll that A and B move. Neither answer depends on the other.
  - `plans/follow-ups/start-search-trims-outer-name-spaces.md`, the same class: the Start from list of the New branch dialog shows only the first page of 50 start branches and drops its `nextCursor` in silence (`packages/app/src/viewer/panels/new-branch-state.ts:55-60` and `:115`). **Location** here does not list that read. That item's problem needs the drop. Neither item waits for the other.
  - `plans/follow-ups/switcher-pull-request-pages-untested.md`, weak link: the same class of problem, for the switcher's pull request read.
- **Recommendation:** B. Each caller then gets the cursor and must follow it or state its cap, so no later list read can drop the later pages in silence.
- **Action:** ask the user, because A and B have real trade-offs: A keeps the item lists and adds a flag to each read, and B changes the return type of every list read and its callers.

The review graded the follow-up Large and recorded `048b6efb` as the earlier example.

Source: [the Milestone 5 review TODO](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/require-the-installation.md?plain=1#L244-L261) of the deleted plan.
