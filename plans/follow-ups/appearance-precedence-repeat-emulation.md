# An appearance spec emulates an unchanged system

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, a finding check of review item 2.
- **Location:** `tests/browser/standalone_appearance_precedence.spec.ts:64-73`.
- **Reason:** The lines are the same on `origin/main`, and the branch did not change them.

- **Background:** The spec "Auto follows the system while the document stays open" emulates a Dark system, then chooses Light, then emulates Dark again to show that the system no longer moves an explicit choice.
- **Problem:** The system is already Dark when the spec emulates Dark the second time, so no media change happens. The final check cannot fail. `packages/viewer/tests/appearance_startup.test.ts` covers the same rule at the unit level.
- **Impact if no action:** The browser step proves nothing, and a reader thinks it does.
- **Root question:** How does the browser spec prove that a system change no longer moves an explicit choice?
- **Options:**
  - **A.** Emulate Light after the Light choice is made under a Dark system, then emulate Dark, and expect Light both times. Effort: Small.
  - **B.** Remove the step and rely on the unit test. Effort: Small.
- **Left out:** Only two approaches are real: make the step change the system, or drop it.
- **Wider fix:** `plans/follow-ups/browser-wait-meets-before-action.md` holds the class.
- **Previous examples:** The spec "under Auto, a system change sets the previews after a scheme address" had the same class, and the branch fixed it.
- **Related:**
  - `plans/follow-ups/browser-wait-meets-before-action.md`, the same class.
- **Recommendation:** A. It keeps one real browser check of the listener after a choice.
- **Action:** fix after merge, apply A, because the problem is outside the scope of the branch.
