# Reference search stops at the loaded rows

- **Severity:** Medium (estimate). **Likelihood:** Rare. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestones 13J and 13P of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`. Updated on 2026-12-11 on the branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, review finding 4011: the code pointers follow the moved lines.
- **Location:** `readRefs` with its comment on `referencePageLimit` at `packages/app/src/viewer/panels/ref-rows.ts:30-78`, `matching` with its comment at `:148-156`, `capped` and `MoreReferences` at `packages/app/src/viewer/panels/switcher.tsx:22-59`, the no-match card and the capped notice at `:220-241`, `packages/app/src/data/publications.ts:43-52`, `:87-97` and `:100-135`, the sections "Branches — `listBranches`" and "Pull Requests — `listPullRequests`" at `docs/protocol/cloud/viewer-read-model.md:46-106` and `docs/api/openapi.json`.
- **Reason:** The fix adds a search term to two API operations, new behaviour at the API boundary that no requirement covers, and only the user approves a new requirement.
- **Checked:** 2026-10-31, at commit `f568853e`. The choice is still open. The switcher still filters only the rows of at most 20 pages, and the list operations still take no search term.
- **Category:** Product bug.

- **Terms:**
  - **Switcher:** The viewer panel that lists a project's branches and pull requests below a search field.
  - **`referencePageLimit`:** The cap on how many reference pages the switcher reads before it stops.
- **Background:** The list operations `listBranches` and `listPullRequests` take no search term. The switcher reads both lists up to `referencePageLimit`, filters the loaded rows with `matching`, and shows the capped notice "More branches and pull requests". So a search cannot reach a reference past the cap, and no control opens a reference by name. A review of the switcher work found this. Its second round split the client half into its own milestone.
- **Problem:** In a repository with more references than the cap, a reader cannot find a branch or pull request past it. `docs/protocol/cloud/viewer-address-state.md` says that "a capped list says how many rows it read and offers both ways on", but the capped notice offers no action, so the protocol and the code disagree until this item lands.
- **Impact if no action:** Large repositories hide some references from the switcher, and the capped notice offers no way to them.
- **Root question:** How does the switcher find any reference of the project, past the loaded rows?
- **Options:**
  - **A.** Keep the client filter and the capped notice. Effort: Small.
  - **B.** Add a search term to `listBranches` and `listPullRequests`, then use it in the switcher. Effort: Large.
    - The term matches the branch name and the pull request number and title.
    - Define the matching rule, its order, its cursors and its visibility checks in `viewer-read-model.md` and the OpenAPI document.
    - Regenerate the client with `cargo xtask openapi`.
    - In the switcher, pass the term, drop `matching` and `referencePageLimit`, and retire the capped notice, its test and its allowance.
    - Keep the search field, and add the loading and empty states that an API search needs.
- **Left out:** Read every page before the first search. One open of the switcher then reads every reference of a large repository.
- **Wider fix:** B. The server then owns search for every client.
- **Previous examples:** `plans/follow-ups/app-list-reads-drop-later-pages.md` is the same class for other lists.
- **Related:** The list below gives the links.
  - `plans/follow-ups/switcher-truncated-list-lacks-mockup.md` draws the capped notice. Draw it before B lands. Close it only after B lands and removes the capped state.
  - `plans/follow-ups/app-list-reads-drop-later-pages.md`, same class. It holds the other app list reads that stop at their first page.
  - `plans/follow-ups/test-helper-comments-cite-plan-calls.md`, same class: it rewords the other comments that name plan milestones, and leaves the Milestone 13J comment of `switcher.tsx:32` to this item.
  - `plans/follow-ups/switcher-no-match-silent-to-screen-readers.md` announces the no-match message. The loading and empty states that B adds change when that message shows, so they change what that item announces, and when.
  - `plans/follow-ups/branchless-project-search-gives-false-hint.md` changes the same no-row branch, `switcher.tsx:220-241`. Its option A decides the no-branches state from the project, so B must keep a fact about the project, that it has no reference, which does not depend on the query.
  - `plans/follow-ups/paged-lists-repeat-moved-rows.md`: the same two reads. A row that moves across the cursor repeats in the joined list, and its D keeps one row for each key in `followPages`. A search through the API still pages, so that rule still applies after B.
  - `plans/follow-ups/switcher-pull-request-pages-untested.md`, same code: B here removes `referencePageLimit` and the capped notice, so that item's cap assertion would go with them.
  - `plans/follow-ups/capped-switcher-notice-offers-no-way-on.md`, same code and cause: it removes the address page's claim that the capped notice "offers both ways on", and B here removes the notice.
- **Recommendation:** B. A server search reaches every reference.
- **Action:** decide after merge, because B adds a search term to `listBranches` and `listPullRequests`, new behaviour at the API boundary that no requirement covers.

`packages/app/src/viewer/panels/switcher.tsx:32` names "Milestone 13J" in a comment. That name pointed into the deleted plan, so this item replaces it. Remove the comment when the work on this item lands.

Source: [Milestone 13J](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L607-L632) and [Milestone 13P](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L633-L659) of the deleted plan.
