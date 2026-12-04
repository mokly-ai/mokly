# The agents panel branch lacks main's migration locks

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the review of the branch `calummoore/agents-panel-m6-agent-logins-muqf`, under "Outside the scope".
- **Location:** `crates/mkc-db/migration-lock.txt:51-52` on the branch `calummoore/adding-agents-panel-plan-brrd`, and the report at `xtask/src/policy/migrations.rs:90-94`.
- **Reason:** Only the orchestrator of that branch merges `origin/main` into it, so a branch made from it must not.

- **Terms:**
  - **Agents panel branch:** `calummoore/adding-agents-panel-plan-brrd`, the branch of the plan `plans/agents-panel.md`. Its milestones run on workspace branches made from it, which merge back into it.
  - **Orchestrator:** the agent session that owns that branch. It alone merges `origin/main` into it, as the `delegating` skill says.
  - **Migration lock:** `crates/mkc-db/migration-lock.txt`, one checksum line for each migration SQL file, sorted by path. `cargo xtask migration-immutability`, which the `cloud-migrations` suite runs, compares it with the local `origin/main` ref, so that no merged migration changes. It needs a fresh `git fetch origin main`.
- **Background:**
  - On 2026-12-04, `origin/main` held 16 commits that the agents panel branch lacked.
  - Those commits add the migrations `202612031200_live_notice` and `202612031201_build_live_notices`, with four lock lines.
  - A `git merge-tree` preview of `origin/main` into the agents panel branch showed conflicts in 18 files, among them `Cargo.lock`, `docs/api/openapi.json`, `packages/app/src/api/generated/schema.ts`, six contract fixtures that need regeneration, and the migration lock, because both sides append after line 51.
- **Problem:** `cargo xtask migration-immutability` reports `migration lock differs from origin/main` for those four files on the agents panel branch and on each branch made from it.
- **Impact if no action:** The check fails on the agents panel branches, and the merge conflicts grow while `main` moves.
- **Root question:** How does the agents panel branch pass the migration immutability check?
- **Options:**
  - **A.** The orchestrator merges `origin/main` into the agents panel branch before its next merge of a workspace branch, as the `delegating` skill asks. In the migration lock, keep every line of both sides, sorted by path, because the check rejects unsorted entries (`xtask/src/policy/migrations.rs:45-47`). Regenerate the OpenAPI document, the app types and the contract fixtures with `cargo xtask openapi` and `cargo xtask mokly-fixtures` after the merge. Effort: Medium, because of the 18 conflicts.
- **Left out:** A merge of `origin/main` into a workspace branch, because only the agents panel branch merges `main`. A change of the check, because the check is right.
- **Wider fix:** None, because the `delegating` skill already asks the primary branch to merge `main` before each merge.
- **Previous examples:** Commit `45b5e8f6b` merged `origin/main` into `calummoore/agents-panel-mokly-connect-plan-o4ll` on 2026-12-04, with a conflict in the migration lock. Commit `98d72ba63` resolved it by keeping every line of both sides, sorted by path.
- **Recommendation:** A. The merge that the skill asks for removes the difference.
- **Action:** fix after merge, apply A, because only the orchestrator of the agents panel branch merges `origin/main`.
