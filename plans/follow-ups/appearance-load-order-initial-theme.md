# The appearance load order has an undocumented step

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, a finding check of review item 4.
- **Location:** `packages/viewer/src/standalone/preference.ts:62-72`, `packages/viewer/src/standalone/startup.ts:39-45`, `docs/protocol/mokly-viewer-appearance-standalone.md:40-41`.
- **Reason:** `origin/main` has the same gap, and the branch only reworded the comment.

- **Background:** On a full page load, the standalone shell resolves its appearance from the stored choice, else the `data-mokly-theme` attribute that the document root already states, else Auto. The protocol doc names only the stored choice and Auto. No server or stub writes `data-mokly-theme` before the bundle runs: the stub HTML in `crates/mokly-model/src/shell.rs` has no such attribute.
- **Problem:** The code reads an input that the protocol does not name and that no producer writes.
- **Impact if no action:** A reader cannot tell whether a pre-set attribute is a supported input.
- **Root question:** Is a theme that the document root states before the bundle runs an input of the standalone appearance?
- **Options:**
  - **A.** Name the step in the protocol doc as a supported input. Effort: Small.
  - **B.** Remove the `initial` input from `resolveAppearance` and its call, if no producer needs it, after a search for every writer of the attribute. Effort: Small.
- **Left out:** Only two approaches are real: keep the input and document it, or remove it.
- **Wider fix:** None, because the `documentation` skill already requires that the protocol names every input.
- **Previous examples:** None found.
- **Recommendation:** B. No producer writes the attribute, and the user asked that only the reader's choice and the system set the appearance.
- **Action:** decide after merge, because B removes an input on `origin/main`.
