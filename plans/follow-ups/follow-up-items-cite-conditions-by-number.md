# Follow-up items cite decision conditions by number

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/json-optimisation-plan-4bg8`, the fix round of its rewritten follow-up items.
- **Location:** the 77 items under `plans/follow-ups/` other than this item that `grep -l -i -E 'condition [0-9]' plans/follow-ups/*.md` finds, such as `access-pane-section-title-mismatch.md`, `api-failure-helper-omits-error-data.md`, `build-worker-shares-api-process.md` and `integration-tests-need-gnu-timeout.md`.
- **Reason:** These items came from earlier branches, and the branch that found them changes only the items that its own work touches.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Follow-up item:** one file under `plans/follow-ups/` that records work that waits until after a merge. The `plans` skill gives its layout.
  - **Decision test:** the test of the `decisions-and-findings` skill that says when an item waits for the user. It lists conditions, such as "the recommended option changes a requirement" and "two or more options have real trade-offs".
- **Background:**
  - The `decisions-and-findings` skill says: "Do not cite a rule, a condition, or a step by its number, as in 'condition 3'. Say what it says, so that the reader does not have to look it up."
  - Its outcome rules say that the reason of `ask the user` says in plain words which condition of the decision test holds, with its evidence, and does not cite a condition by a number. The Action slot of its item layout says the same. The follow-up template of the `plans` skill uses that layout for the body of an item.
  - Before skills commit `6d16923` of 2026-10-31, the decision test numbered its conditions, and the Action slot asked for the number of the condition that holds. The numbers meant these conditions:
    1. The recommended option changes a requirement or a decision in force.
    2. The recommended option adds behaviour at a boundary that no requirement covers.
    3. The recommended option is blocked.
    4. Two or more options have real trade-offs, and no option is clearly best.
    5. The user asked to bring the choice to them.
    6. The item comes from a review, and the review-fix rule does not let the agent fix it without the user.
  - Before skills commit `f1f47b0` of the same day, a Large option was blocked. So "condition 3 holds: B is Large" was a valid reason in an item that was written before that commit. Today the effort of an option is not a condition of the decision test. An option that needs infrastructure, adds a gate, or changes a requirement still is one.
  - The follow-up items stand alone, so a reader must understand each reason without the skill text.
  - On 2026-12-01 the branch that found this rewrote the numbered reasons of the five items that it changes: `app-list-reads-drop-later-pages.md`, `pr-39-doc-fixes-still-apply.md`, `reference-search-stops-at-the-cap.md`, `viewer-projects-without-workspaces-lacks-mockup.md` and `viewer-unresolved-project-lacks-mockup.md`. Each kept its Kind under the decision test of that day. The branch also removed from the two mockup items the name of `switcher-failed-attempt-over-ready-lacks-mockup.md`, which does not exist. The three real items from the same deleted plan already name each other.
- **Problem:**
  - 77 items cite a condition by its number. 27 of them write "condition 3 holds", and 23 cite condition 6.
  - 12 of them give an effort grade in that reason, such as "B is Large", which is no condition today. Some of these also name a condition that still holds, such as "a Large infrastructure change" at `build-worker-shares-api-process.md:25`, or a reason at the API boundary at `github-identity-403-lacks-typed-reason.md:33`.
- **Impact if no action:** A reader must look up an old version of the skill to understand why an item waits, and an item whose only reason is its effort waits for the user with no valid reason.
- **Root question:** How does each follow-up item state why it waits, so that a reader with only the repository understands it?
- **Options:**
  - **A.** Rewrite the reason of each of the 77 items in plain words. Apply the decision test of the day again to each item, and correct its **Kind** and **Action** to the result. Effort: Medium.
- **Left out:**
  - A check of the repository suite that fails when an item cites a condition by number. It adds a gate, which only the user approves. Since skills commit `6d16923` the decision test has no numbers to cite, so a new item can copy a number only from an old item, which A rewrites.
  - A sentence in the follow-up template of the `plans` skill. The template has no Action slot of its own. Its body uses the item layout of the `decisions-and-findings` skill, whose Action slot already says not to cite a condition by its number.
  - Keep the numbers, and add the old condition list to `plans/README.md`. The items must stand alone, the old list no longer matches the skill, and a user decision of 2026-12-10 deleted that index.
  - Fewer than three approaches remain, because the skill already removed the source of the numbers.
- **Wider fix:** None needed. Skills commit `6d16923` of 2026-10-31 already removed the numbers from the decision test, the structural fix of the class. A rewrites the items from before that commit.
- **Previous examples:** `plans/follow-ups/follow-up-text-errors-2026-11-22.md` records an earlier case: `prepare-only-describe.md:57` and `light-sidecar-entry.md:99` name "workspace 234" and "workspace 233", numbers that only another system explains.
- **Related:**
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md): the same class. It removes numbers that only another system explains.
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md): the same files. It changes line 3 of `browser-integrity-check-unmanaged.md` and of `rollout-skips-secret-shape-checks.md`, two of the items here, so one branch can fix both.
  - [follow-up-template-workspace-rule.md](./follow-up-template-workspace-rule.md): the same kind of fix, an item rule that the follow-up template does not show. Its fix changes the shared `plans` skill, so it waits for the user.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same rule. Its later case of pull request #768 records item bodies that name review finding numbers and plan labels, which only another document explains. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): the same class, and that item adds a reverse link here and edits items whose **Action** this item rewrites.
  - [pr-39-doc-fixes-still-apply.md](./pr-39-doc-fixes-still-apply.md): a weak link. The **Background** here names it among the five items whose numbered reasons the branch that found this rewrote on 2026-12-01. Neither item waits for the other.
- **Recommendation:** A. It removes every case and corrects the items whose only reason was their effort.
- **Action:** fix after merge, apply A, because the items come from many earlier branches, outside the plan of the branch that found them.
