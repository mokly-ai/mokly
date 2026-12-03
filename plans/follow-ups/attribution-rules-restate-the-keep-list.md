# Attribution rules restate the keep list

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/high-component-usage-fgsr`, the finding check of review finding 5.
- **Location:** `docs/protocol/mokly-css-attribution-rules.md:41-45`.
- **Reason:** The incomplete list was on `origin/main` before that branch, which only changed one word in it.

- **Terms:**
  - **Keep list:** the closed list of CSS cases that Mokly keeps as unresolved evidence. Its home is "Kept Constructs" in `docs/protocol/mokly-css-attribution.md`.
  - **Unresolved:** evidence that keeps a view in Changes without proof of which elements a changed rule reaches.
  - **Excluded:** evidence that a changed stylesheet has no changed rule that applies on a view. It gives the view no Changes row.
- **Background:** Mokly decides from CSS rules whether a stylesheet edit can change a view. The closed keep list in `docs/protocol/mokly-css-attribution.md` names every case that Mokly cannot resolve. The paragraph after that list adds analysis failures. `docs/protocol/mokly-css-attribution-rules.md:41-45` restates the list in one sentence: matched custom properties, global selectors, unreadable selectors, changed references, and parse failures.
- **Problem:** The restated list leaves out shadow-scoped selectors, selector-less at-rules, unresolvable nesting, and analysis failures.
- **Impact if no action:** A reader of the rules page can think those cases are excluded, and each change to the keep list must edit two pages.
- **Root question:** Where should the rules page get the keep list?
- **Options:**
  - **A.** Add the missing cases to the restated sentence. Risk: the two lists can drift again. Effort: Small.
  - **B.** Replace the restated list with a link to "Kept Constructs" in `docs/protocol/mokly-css-attribution.md`. Cost: a reader follows one link. Effort: Small.
  - **C.** Move the closed list to the rules page and link to it from `docs/protocol/mokly-css-attribution.md`. Cost: the decisions next to each kept case move too, and the main contract loses its own list. Effort: Small.
- **Left out:** None.
- **Wider fix:** None. The `documentation` skill already says that each fact lives in one place.
- **Previous examples:** `plans/follow-ups/cloud-version-gate-copies.md` and `plans/follow-ups/sidecar-request-term.md` record other rules restated on more than one page.
- **Related:** `plans/follow-ups/ignored-content-hides-css-selector-matches.md`: its options A, C, and D change the closed keep list. Fix this item first, so that only one list changes.
- **Recommendation:** B. The list keeps its home next to its decisions and gets one copy.
- **Action:** fix after merge, apply B, because the problem was on `origin/main` before the change that found it.
