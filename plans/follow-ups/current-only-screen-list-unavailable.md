# Current-only screen list stays unavailable

- **Severity:** Medium (estimate). **Likelihood:** Common. **Effort:** Large (estimate). **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone F7 of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `crates/mkc-api/src/viewer/service.rs:92-110`, `crates/mkc-api/src/viewer/share_validation.rs:17-24`, `docs/protocol/cloud/viewer-read-model.md:190-206`, `docs/protocol/cloud/rest-api-surface.md:40-42` and `docs/ops/deploy.md:834-838`, the paragraph after the one that starts "This deployed proof" of [Publish Proof](../../docs/ops/deploy.md#publish-proof), from "A current-only publication is viewable".
- **Reason:** The adoption replaces the documented 503 requirement, so it needs the user's approval.
- **Checked:** 2026-10-31, at commit `f568853e`. The decision is still open. `listScreens` and screen-specific Share still return `operation-unavailable` without a comparison. The pinned v5 catalogue already carries screens with paths, titles and views.
- **Category:** Product bug.

- **Terms:**
  - **Current-only listing:** The `listScreens` answer for a publication that has no comparison, from the current content alone.
  - **Screen-specific Share:** A Share link that pins one screen of a publication.
- **Background:** The list below gives the facts.
  - Current-only `listScreens` and screen-specific Share return 503 `operation-unavailable`. Publication-level Share works.
  - The initial scope moved this work to the backlog on 2026-09-18, to run when Mokly released a current-screen artifact.
  - `docs/protocol/cloud/viewer-read-model.md:194-196` says that the catalogue index supplies the package's screen metadata, and that the API projects comparison-backed publications only.
  - `docs/ops/deploy.md:834-838`, the paragraph after the one that starts "This deployed proof" of [Publish Proof](../../docs/ops/deploy.md#publish-proof), from "A current-only publication is viewable", says the API returns `operation-unavailable` until the cloud adopts the catalogue metadata for those operations.
  - On 2026-10-31 the declarations of the pinned `@mokly/viewer` showed that the v5 catalogue already carried the screens, with their paths, titles and views.
  - On 2026-11-17 the cloud reads catalogue index version 9 of the workspace Mokly packages. Every upload carries the index, and its current screen records carry their paths, titles and views. The API projects screens from that index only for a publication with a comparison: the Screens arm in `crates/mkc-api/src/viewer/service.rs:92-110` answers `operation-unavailable` at line 93 when the publication has no comparison file.
  - So the missing Mokly artifact is no longer the blocker, and no Mokly change is needed for the metadata.
  - On 2026-11-30 the user chose that, with the change that raises the catalogue index to version 11, `listScreens` answers 503 `operation-unavailable` for a publication whose stored index has an older version. The Share panel then hides its Screen group, as it does for a publication without a comparison. The index records of version 11 keep each screen's path, title and views.
- **Problem:** Readers of a publication without a comparison cannot list its screens or share one screen. The catalogue index already carries the screen metadata, but the API reads it only for a publication with a comparison.
- **Impact if no action:** Share links stay publication-level for every current-only publication.
- **Root question:** How does the API list the screens of a publication without a comparison?
- **Options:**
  - **A.** Keep the operations unavailable. The verification that this option first held is done: the catalogue carries the documented screen metadata. Effort: Small.
  - **B.** Adopt the metadata for current-only listing and screen-specific Share: read the stored index of every publication, also without a comparison. Keep the 503 for a stored index of an older version. Keep the publication-level Share. Do not infer screen metadata from file names or undocumented HTML. Make the API smoke at `scripts/cloud/smoke_viewer_reads.py:193-196`, which expects the 503 today, require both operations. Screen-specific Share checks the stored screen views at `crates/mkc-api/src/viewer/share_validation.rs:36-38`, and the trigger at `crates/mkc-db/migrations/202611021200_publication_base_comparison/up.sql:9-20` refuses those rows without a comparison. So B needs a migration that admits them, or a Share check that reads the index, which breaks the rule of `docs/protocol/cloud/viewer-read-model.md:230-231` that only `listScreens` reads the stored index. Effort: Large.
- **Left out:** Infer screens from file names. The artifact boundary forbids undocumented inputs.
- **Wider fix:** None, because this item is one missing adoption, not a class of problem.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/screens-api-reparses-index.md`: the same code, and the options interact. Its option C serves the screens list from the database. If it lands first, option B here must also store the screens of a publication without a comparison.
  - `plans/follow-ups/screen-page-memory-bound.md`: the same code. Option B here lists more publications through the same Screens arm and projection, so their pages need the memory bound of that item.
  - `plans/follow-ups/index-parse-copies-titles.md`: the same sizing. Option B here adds one stored-index parse for each current-only publication, of the kind that that item sizes.
  - `plans/follow-ups/older-index-screen-list-logs-error.md`: the same 503, for a publication whose stored index has an older version. That item decides how the API logs `operation-unavailable`. Option B here lists the screens of a publication without a comparison, so fewer requests get that 503.
  - `plans/follow-ups/share-screen-load-failure-lacks-mockup.md`: a weaker link, the same rules at `docs/protocol/cloud/viewer-read-model.md:190-206`. Option B here lets the screens list of a publication without a comparison fail too, so the failure state that that item draws can then show for such a publication.
  - `plans/follow-ups/pr-39-doc-fixes-still-apply.md`: a weak link, the same section. Its fix 5 edits the screens section of `docs/protocol/cloud/viewer-read-model.md` at lines 204-209, which overlap the lines 190-206 that this item cites. Neither item waits for the other.
- **Recommendation:** B. The metadata exists in every current index, and the adoption removes a 503 that readers meet.
- **Action:** decide after merge, because B replaces the 503 requirement of `docs/protocol/cloud/viewer-read-model.md`, and no recorded user decision covers that change.

Source: [Milestone F7](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L1094-L1116) of the deleted plan.
