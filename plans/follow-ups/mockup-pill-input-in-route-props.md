# Mockup routes carry the pill's status by hand

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch `calummoore/branch-status-indicator-c8mj`, review finding 9 (the wider fix that the branch split off).
- **Location:** under `docs/mockups/src/screens/product/viewer/`: `published-slots.tsx:16-30` and `:95-125`, `slots.tsx:55-80`, `:87-120` and `:140-172`, `pull-request-page.tsx:50-89`, `standalone-page.tsx:90-137`, `screen.tsx:14-60`, `chrome.tsx:30-35` and `:110-116`, `published-viewer.tsx:45-49`, `version-screen.tsx:28-40`, and the `publicationMeta` callers in `standalone-screen.tsx`, `build-screen.tsx`, `wait-screens.tsx` and `publish-screen.tsx`.
- **Reason:** The fix moves the pill out of two route components and every page that fills them, which is wider than the branch that found it.

- **Terms:**
  - **Publication pill:** The control in the centre of the viewer's top bar that names the open branch or pull request and opens the switcher.
  - **`PillMeta`:** The mockup type in `docs/mockups/src/screens/product/viewer/pill.tsx` that holds the pill's state, its words, the short SHA and a pull request's author.
  - **Published route and fallback route:** The two ways a viewer mockup draws its bar. The published route draws the embedded catalogue with the cloud controls in the package's top-bar slots (`PublishedSlotCenter`). The fallback route draws the cloud's own bar over a stage card (`BranchSlot`, `PullRequestSlot`). A page picks the route with `isPublishedPath` in `screen.tsx`.
- **Background:**
  - Both routes draw the pill through `ReferenceTrigger`, which takes one `PillMeta`.
  - Each page builds the status and passes it down by props: `PublishedSubject.meta` on the published route, and `meta` on `BranchSlot` and `PullRequestSlot` on the fallback route. `PullRequestPage` builds the status with the author once and passes it to both.
  - A desktop drawing draws one pill for each bar composition, because a static drawing cannot measure its bar.
  - Since the user's decision of 2026-12-08, each state draws its own mark (`PillMark` in `pill.tsx`), which the pill derives from the state that `PillMeta` holds.
- **Problem:**
  - Every new pill input must be added to both routes' props and to each page that fills them. The author of a pull request needed edits in `PublishedSubject`, `PullRequestSlot` and `PullRequestPage`.
  - The published route shows only a ready publication (`docs/protocol/cloud/viewer-host.md`), but `PublishedSubject.meta` accepts any state. A page that passed a non-ready status there would draw a non-ready pill over a ready catalogue. No drawing does this today: every caller that passes a non-ready `publicationMeta` also passes a `stage`, so `isPublishedPath` sends it to the fallback route.
- **Impact if no action:** Each pill change costs edits in several route files, and the type allows a status that the published route never shows.
- **Root question:** How can every mockup bar draw its pill from one input that cannot hold a status the route never shows?
- **Options:**
  - **A.** Type the published route's status as ready only, `PillMeta & { state: "ready" }`, with a type guard beside `isPublishedPath`. Cost: one guard and a narrower type in two pages; the pill inputs stay in the route props. Effort: Small.
  - **B.** Pass each route a function that draws the pill for one bar composition. The page builds the pill once, and both routes call the function. No route prop then names a pill input. Cost: every page and both route components change, and the route components lose their own pill wiring. Effort: Medium.
  - **C.** Option B, with the ready-only type of option A on the published route's function. Cost: the cost of B and one guard. Effort: Medium.
- **Left out:** A shared module of status rules for the app and the mockups: the app and the mockups keep separate code, and the mockups import nothing from the app.
- **Wider fix:** C. No route prop names a pill input, and the published route cannot receive a non-ready status.
- **Previous examples:** None found of a pill input carried by hand through route props.
- **Related:** `plans/follow-ups/compact-waiting-pill-lacks-chevron.md` changes `BranchSlot` and `SlotPlaceholder` in the drawings' `slots.tsx`; `plans/follow-ups/empty-reference-named-twice.md` and `plans/follow-ups/failed-entry-read-says-not-published.md` change the hand-written pill words that this item moves.
- **Recommendation:** C. It removes the class of edit and the wrong state in one change of the mockup routes.
- **Action:** fix after merge, apply C, because the fix moves the pill out of the route components, which is wider than the branch that found it.

Check the change with `npm run mockups:build`, `npm run mockups:typecheck` and `npm run mockups:test`, as `docs/mockups/README.md` says.
