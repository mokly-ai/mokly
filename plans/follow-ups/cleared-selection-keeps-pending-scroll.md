# A cleared selection keeps its pending scroll

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 29 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/canvas_selection.ts` (the reducer)
  and `packages/viewer/src/shell/workspace_inspect.tsx`.
- **Reason:** The review that followed the third fix round found it, and
  the branch had used its fix rounds (Cal, item 27 C).

- **Source:** Review.
- **Category:** Product bug.
- **Background:** A new selection scrolls Inspect to its Selection section.
  While Inspect is hidden, behind another tab or in a closed sheet, the scroll
  waits until Inspect shows (`scrollToStartWhenShown`).
- **Problem:** Clearing the selection, such as with Escape, leaves the waiting
  scroll in place, so Inspect later scrolls to an empty Selection section.
  Also, the reducer's `restore` action, after a click that navigates, puts
  back an earlier reveal count and can make a scroll that nobody asked for.
- **Impact if no action:** Inspect can jump past the entry's details after the
  reader cleared the selection.
- **Root question:** Which state owns a scroll request, so that the request ends
  when the selection that made it ends?
- **Options:**
  - **A.** `WorkspaceInspect` cancels the waiting scroll when it gets an empty
    selection, through a ref. Effort: Small.
  - **C.** The selection reducer ends the request when it clears the selection,
    with a request token in place of the count. Effort: Small.
  - **D.** The right panel owns all requests to hidden panel content, and drops
    a stale one. Effort: Medium.
  - **E.** `scrollToStartWhenShown` takes a `stillWanted` check that runs when
    the element gets a box. Effort: Small.
- **Left out:** Dropping all hidden requests, because it undoes finding 10.
- **Wider fix:** C for the selection, D for stale requests to hidden content.
- **Previous examples:** Finding 10 of this branch; `2b77e612c`.
- **Related:** `host-tab-deferred-scroll-untested.md`: one browser case can
  cover both.
- **Recommendation:** C. It covers every clear path in one place.
- **Action:** fix after merge, apply C, because the branch used its fix rounds.
