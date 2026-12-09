# Viewer catalogue page names frame probe wire version 3

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the review of the branch `calummoore/mokly-desktop-preview-error-13rm`.
- **Location:** `docs/protocol/cloud/viewer-catalogue.md:70-71`.
- **Reason:** The review found it outside the diff of that branch.

- **Background:** `docs/protocol/mokly-format-versions.md` gives frame probe wire version 6, and the viewer rejects version 3. The cloud viewer catalogue page says "Frame probe navigation uses wire v3 and `screenPath`".
- **Problem:** The page names a wire version that the viewer rejects.
- **Impact if no action:** A reader takes the wrong wire version from the cloud page.
- **Root question:** Where does the cloud viewer catalogue page take the frame probe wire version from?
- **Options:**
  - **A.** Replace the version with a link to the version inventory of `docs/protocol/mokly-format-versions.md`. Effort: Small.
  - **B.** Write version 6. The page then goes stale at the next wire change. Effort: Small.
- **Left out:** None. A test may not read protocol pages.
- **Wider fix:** A. One home for the version.
- **Previous examples:** `docs/protocol/cloud/mokly-artifact-compatibility.md` gave version 4 until 2026-12-02.
- **Recommendation:** A. It cannot go stale.
- **Action:** fix after merge, apply A, because the problem is outside the diff.
