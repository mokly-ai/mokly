# Fix pull requests leave late items open

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the implementation review of the branch `calummoore/live-channel-foundation-implementation-n1hi`, the finding check of review finding 3.
- **Location:** `skills/finish-work/references/ci.md` of the shared skills repository `Firna-AI/skills`.
- **Reason:** The fix belongs to the shared skills, not to this repository.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Fix pull request:** a pull request that fixes a CI failure. It first claims the failure on a `ci-fix/` branch, as `references/ci.md` of the shared `finish-work` skill says.
- **Background:**
  - A fix pull request searches `plans/follow-ups/` on `origin/main` for items about its failure only before its claim.
  - On 2026-11-25, PR #507 claimed a flaky readiness spec at 05:02 UTC. Two items for the same flake merged later, with PRs #500 and #510. PR #507 merged at 11:48 UTC, and both items stayed open until `main` deleted them later.
- **Problem:** An item that merges after the claim stays open after the fix merges, so the follow-up list shows done work.
- **Impact if no action:** A later branch can pick up and redo work that a merged fix already did.
- **Root question:** How does a fix pull request close every item about its failure, also an item that merged after its claim?
- **Options:**
  - **A.** Before its merge, a fix pull request searches `plans/follow-ups/` on `origin/main` again and deletes each item about its failure. Effort: Small.
  - **B.** A, plus a line in each flaky-test item that names the spec, so the search finds it by the spec path. Effort: Small.
- **Left out:** A check that blocks the merge is a new gate. No third approach is real.
- **Wider fix:** A. It is the step that the rule lacks.
- **Previous examples:** PRs #500, #507 and #510.
- **Recommendation:** A. One added step closes the gap.
- **Action:** fix after merge, apply A, in the shared skills repository.
