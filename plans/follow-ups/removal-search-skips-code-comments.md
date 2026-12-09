# The removal search skips code comments

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, review item 4.
- **Location:** The `git-commit` skill of `Firna-AI/skills`, its section "Removals and renames".
- **Reason:** The fix changes the shared skills repository, which needs its own pull request and the user's agreement.

- **Background:** When a change removes or renames a feature, the "Removals and renames" rule of the `git-commit` skill searches `docs/`, `plans/`, and every `README.md` for its name. The branch removed the standalone `scheme` pin of the appearance, and the comment of `ExplicitAppearance` in `packages/viewer/src/standalone/preference.ts` still said "pin or store". The review found it, and the branch fixed it.
- **Problem:** The search does not reach code comments, so a comment that names a removed mechanism stays.
- **Impact if no action:** Code comments describe mechanisms that no longer exist, and a reader looks for them.
- **Root question:** How does a removal or a rename reach every comment that names the removed mechanism?
- **Options:**
  - **A.** Rely on review to find stale comments. Effort: Small.
  - **B.** Extend the rule: when a change removes or renames a mechanism, also search the code comments and names of the changed packages. A short word returns unrelated hits. Effort: Small.
- **Left out:** A lint that checks code links in comments: a comment names a concept, not always an identifier. Only two approaches are real, because the search is the only step that looks for the name.
- **Wider fix:** B.
- **Previous examples:** Commits `098d1080a`, `195dbe388`, and `42f8014e9` fixed stale comments that a review found.
- **Recommendation:** B. It moves the check to the step that already searches for the name.
- **Action:** decide after merge, because the change is in the shared skills repository and needs the user's agreement.
