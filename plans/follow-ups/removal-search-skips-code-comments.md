# The removal search skips comments and test names

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, review items 4 and 6.
- **Location:** The `git-commit` skill of `Firna-AI/skills`, its section "Removals and renames".
- **Reason:** The fix changes the shared skills repository, which needs its own pull request and the user's agreement.

- **Background:** When a change removes or renames a feature, the "Removals and renames" rule of the `git-commit` skill searches `docs/`, `plans/`, and every `README.md` for its name. The branch removed the standalone `scheme` pin of the appearance, and the comment of `ExplicitAppearance` in `packages/viewer/src/standalone/preference.ts` still said "pin or store". The review found it, and the branch fixed it.
- **Problem:** The search does not reach code comments or test names, so text that names or states a removed mechanism stays. In the same branch, a test name kept the removed condition "before the reader chooses", a test variable was still named `pinned`, and a new browser test name misstated the new rule without any removed word.
- **Impact if no action:** Code comments and test names describe mechanisms that no longer exist, and a reader looks for them.
- **Root question:** How does a removal or a behaviour change reach every comment and test name that names or states the old mechanism?
- **Options:**
  - **A.** Rely on review to find stale comments. Effort: Small.
  - **B.** Extend the rule: when a change removes or renames a mechanism, also search the code comments and names of the changed packages. A short word returns unrelated hits, such as the "pinned delivery" of comparisons. Effort: Small.
  - **C.** Extend the `testing` skill step that updates the tests of an old behaviour: the author also re-reads each test name, comment, and variable name of those tests against the new rule. It also finds text that misstates the rule with no removed word. Effort: Small.
- **Left out:** A lint that checks code links in comments or the words of removed features: a comment names a concept, not always an identifier, and a word such as "pin" has live uses.
- **Wider fix:** C for test text, B for code comments.
- **Previous examples:** Commits `098d1080a`, `195dbe388`, and `42f8014e9` fixed stale comments that a review found.
- **Recommendation:** B and C. B moves the check to the step that already searches for the name, and C catches the text that no name search finds.
- **Action:** decide after merge, because the change is in the shared skills repository and needs the user's agreement.
