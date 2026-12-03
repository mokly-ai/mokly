# A failed settings home read repeats without a limit

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-06, from the check of finding 82 of the round 1 review of `calummoore/skeleton-sizing-mismatch`.
- **Location:** `packages/app/src/settings/layer-address.ts:97-102`, where `useLayerAddress` reads the reader's home for a wide settings route and the read's `catch` clears `redirecting`. `resolveHome` is in `packages/app/src/navigation/destinations.ts`.
- **Reason:** The code moved unchanged from `origin/main`, so the fix belongs to a separate branch.
- **Checked:** 2026-11-06, after the fix of review finding 82: on a wide surface, the settings dialog's wait now stays on screen during the repeated reads, instead of a blank page. The repeated reads remain.
- **Category:** Product bug.

- **Background:** On a wide surface, a durable settings route resolves the reader's home with `resolveHome` before it opens the dialog over that page. A failure clears its `redirecting` flag.
- **Problem:** When `resolveHome` fails, the effect runs again and sends the failed read again, with no limit. The dialog's wait stays on screen the whole time.
- **Screenshot:** None, because nobody reproduced a failed home read in a browser. A picture would show the dialog's wait that never ends.
- **Impact if no action:** A failed read loops quietly. The reader sees only the wait, with no failure and no way to try again.
- **Root question:** What does the settings layer do when its home read fails?
- **Options:**
  - **A.** Stop after a failure and draw the settings error with one Try again, as other settings reads do. Effort: Small.
- **Left out:** Retry with a delay. It still hides the failure from the reader. Fewer than three approaches are real, because the layer either stops and reports the failure or reads again.
- **Wider fix:** None, because the loop lives in one effect, so the fix is local.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/checkout-landing-recreates-or-loses-its-page.md`, the same code. Its recommended fix rebuilds the wide hand-over of `useLayerAddress`, so one branch can fix both.
- **Recommendation:** A. It reports the failure as other settings reads do, with one Try again.
- **Action:** fix after merge, apply A, because the code is outside the change that found it.
