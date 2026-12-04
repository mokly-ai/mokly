# A retry removes the refusal and moves the control

- **Severity:** Low. **Likelihood:** Common. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-06, from the check of finding 41 of the round 1 review of `calummoore/skeleton-sizing-mismatch` (`plans/loading-states-match-content.md`).
- **Location:** `packages/app/src/settings/write.ts:196` (`run` clears the error when the retry starts) and `packages/app/src/components/write-failure.tsx`.
- **Reason:** Keeping the refusal on screen during a retry changes visible behaviour that no requirement states, so the user decides.
- **Category:** Product bug.

- **Terms:**
  - **Refusal:** The write-failure fragment: the cause line above the control and the request reference in a collapsed Details below it.
  - **Write in progress:** The composition in `docs/protocol/cloud/folio-chrome.md` that says the form keeps its layout and the pressed control keeps its place while its write runs.
- **Background:** When a write fails, its form draws the refusal around the control, and the control becomes the way to try again. When the reader presses it, the write clears the refusal at once and then runs.
- **Problem:** Clearing the refusal when the retry starts removes the cause line above the busy control and the Details below it, so the control and the content below it move while the retry runs. Write in progress says that the form keeps its layout and the pressed control keeps its place.
- **Impact if no action:** A retry still moves the form by the height of the refusal, the kind of move that the change of 2026-11-04 removed elsewhere.
- **Root question:** What does a form show above and below its control while a retry runs?
- **Options:**
  - **A.** Change nothing: the refusal clears when the retry starts. Each retry keeps moving the form by the height of the refusal. Effort: Small.
  - **B.** Keep the refusal on screen until the retry answers, then replace it with the new answer; announce a second identical refusal again. The reader sees the old cause while the new attempt runs. Effort: Medium.
- **Left out:** Reserve the refusal's height at rest. Every form would carry empty space.
- **Wider fix:** B. It is one change in `run` of `useWrite`, which every write uses, so it covers every form.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/write-done-runs-after-unmount.md` changes the same function, `run`, for another reason: it runs a write's `done` after the screen is gone.
  - `plans/follow-ups/write-failure-survives-changed-input.md`, options that must agree. Its option B decides whether a failure leaves at the first change of the sent value or at the next attempt, and B here keeps a refusal until the retry answers.
- **Recommendation:** B. It keeps the control in place, as Write in progress asks, and the old cause stays until the new answer replaces it.
- **Action:** ask the user, because B changes visible behaviour that no requirement states.
