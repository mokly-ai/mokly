# View latest waits a minute on an old link

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/branch-status-indicator-c8mj`, review round 2, outside its scope.
- **Location:** `packages/app/src/viewer/latest.ts:13` and `:55-80`, `packages/app/src/_tests_/viewer/latest.test.ts`, `docs/protocol/cloud/viewer-address-state.md:160-163`.
- **Reason:** The branch that found it changed the publication pill, not the newer-publication poll.

- **Terms:**
  - **View latest:** The full bar's control that offers a newer ready publication of the open branch or pull request, without moving the reader.
- **Background:**
  - `useLatestPublication` in `latest.ts` asks for the reference's newest ready publication with `setInterval(ask, latestPollIntervalMs)`, where `latestPollIntervalMs` is 60,000. It also asks on each `visibilitychange`, but `ask` returns at once unless the tab is visible.
  - `viewer-address-state.md` says: "The visible tab polls its current reference every sixty seconds; a hidden tab does not."
  - A publication address reads only the publication at entry, not its reference row (`packages/app/src/viewer/entry.ts:183-189`).
  - The two tests in `latest.test.ts` do not cover when the first ask runs.
- **Problem:** The first ask runs 60 seconds after the page opens, or when the tab becomes visible. A reader who opens an old publication address sees no View latest for up to a minute, although a newer publication already exists.
- **Screenshot:** None, because a static drawing shows no time; the state is the full bar of an old publication in its first minute, with no View latest.
- **Impact if no action:** A reader on an old link can read an outdated catalogue for a minute without knowing that a newer one exists.
- **Root question:** How soon after opening a publication does the reader learn that a newer one exists?
- **Options:**
  - **A.** Ask once when the hook starts in a visible tab, then every sixty seconds as now. Add a test with a fake clock that the first ask runs at once. The protocol already allows it: a first ask is part of polling every sixty seconds. Cost: one more read per page open. Effort: Small.
  - **B.** Read the reference row at entry of a publication address, and offer View latest from its newest publication at once. Cost: a new read for every publication address, and a second path that offers View latest. Effort: Medium.
- **Left out:** A shorter interval: it adds load for every open tab and still waits.
- **Wider fix:** None. One hook owns the poll.
- **Previous examples:** `plans/follow-ups/compact-viewer-hides-latest-publication-offer.md` records another gap of the same offer.
- **Related:**
  - `plans/follow-ups/compact-viewer-hides-latest-publication-offer.md`: the same offer; fix the two together if one branch takes both.
  - `plans/follow-ups/older-publication-date-hard-to-find.md`: its option D shows a date beside View latest and names this wait as a cost.
- **Recommendation:** A. One immediate ask closes the gap with no new read path.
- **Action:** fix after merge, apply A, because the poll is outside the branch that found it, and an immediate first ask keeps the sixty-second rule of the protocol.
