# The plan index misses an active plan

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch `calummoore/json-optimisation-plan-4bg8`, found by the check of a plan review finding.
- **Location:** `plans/README.md:9-15` and `plans/commit-ordered-catalogue.md:3`.
- **Reason:** The fix edits `plans/commit-ordered-catalogue.md`, a plan that the branch which found the gap does not touch, and the gap was on `main` before that branch.

- **Terms:**
  - **Plan index:** the file `plans/README.md`, which lists each plan file under the heading Active Plans or Completed Plans.
- **Background:**
  - Each plan under `plans/` records its status in the first paragraph below its title, as a line that starts with `Status:`.
  - A user decision of 2026-10-31 keeps the plan index beside those status lines. `plans/privacy-retention-alignment.md:175-177` records it: "keep this plan and the `plans/README.md` index, with Active and Completed sections, and link the index from the root README. This overrides the shared `plans` skill."
  - The index says: "This index lists the plan files that remain in this branch." Each entry is a link with the plan title, an em dash and a one-line summary in lower case, as `plans/README.md:11-15` shows.
  - Commit `5cba4dc4b` of this repository, #350 of 2026-11-20 at 00:03 UTC, brought the index back when it combined Mokly Cloud into the repository. Commit `3f01b5f4e`, #375 of 2026-11-20 at 05:45 UTC, added `plans/commit-ordered-catalogue.md` about six hours later, with no index entry. `AGENTS.md` has no rule about the index.
- **Problem:**
  - `plans/commit-ordered-catalogue.md` starts with `Status: Active`, but the Active Plans list of `plans/README.md` does not name it.
  - Its status line says "[PR #375](https://github.com/mokly-ai/mokly/pull/375) is open". PR #375 merged on 2026-11-20 as commit `3f01b5f4e`. No design decision of that plan has an answer, and no open pull request implements it.
- **Impact if no action:** A reader of the index does not find one active plan, and the plan's own status line names a pull request state that is no longer true.
- **Root question:** How does a reader of `plans/` find every active plan with its true state?
- **Options:**
  - **A.** Add this entry to the Active Plans list of `plans/README.md`, as Markdown: `- [Commit-ordered branch catalogue](./commit-ordered-catalogue.md) — let each branch and pull request address open its newest publication in commit order, not in upload order.` In `plans/commit-ordered-catalogue.md:3`, replace `[PR #375](https://github.com/mokly-ai/mokly/pull/375) is open.` with `[PR #375](https://github.com/mokly-ai/mokly/pull/375) merged on 2026-11-20 and brought this plan to main. No implementation pull request is open.` Keep the other sentences of that line. Effort: Small.
  - **B.** A script writes the lists of `plans/README.md` from the `Status:` line and the title of each plan file, as `npm run palette:generate` writes its files, and a drift check, as `npm run palette:check` does for the palette, fails when the committed index differs. One source of status then remains, and the user decision keeps its index. The drift check is a new check in the gate, so the user must approve it. Effort: Medium.
  - **C.** Replace the manual lists with a pointer to the status lines of the plan files. This reverses the user decision of 2026-10-31, so the user must approve it. Effort: Small.
  - **D.** A, and add a rule to `AGENTS.md`: each change that adds, completes or deletes a plan updates `plans/README.md`. A rule can be missed, as #375 shows. Effort: Small.
- **Left out:** A test that every plan file with a `Status:` line appears in the index. The `testing` skill puts plans and docs under "What never gets a test", apart from link checks and drift checks of generated files, which B covers.
- **Wider fix:** B. A generated index cannot drift from the status lines, and it keeps the user decision. C also removes the drift, but it reverses that decision.
- **Previous examples:** Commit `60d483709`, #133 of 2026-10-05, closed merged plans and deleted the earlier plan index of this repository.
- **Recommendation:** A. It fixes the gap at once and keeps the user decision.
- **Action:** fix after merge, apply A, because the gap was on `main` before the branch that found it, and the fix edits a plan that this branch does not touch. The branch that applies A records the wider fix B as its own follow-up item with the kind Needs decision, because B adds a check to the gate.
