# Session and build starts build their own plan refusal

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`, review finding 167.
- **Location:** `crates/mkc-api/src/builds/scheduling.rs:33`, `crates/mkc-api/src/agent_sessions/starts.rs`.
- **Reason:** The fix changes the build service, which the agent session branch does not otherwise change.

- **Background:** `billing-plan-gates.md` refuses a build request and an agent session start on a private project of a Free workspace with `plan-required` and `data: {requiredPlan: "team", feature: "private-projects"}`. Both starts call `Plan::allows_publication` with the project visibility.
- **Problem:** Each start still builds the `PlanRequired { required_plan: Team, feature: "private-projects" }` value itself, so the refusal data has two copies.
- **Impact if no action:** A change to the refusal data or to the gate's inputs can reach one start and not the other.
- **Root question:** How do the build and session starts give the same plan refusal from one definition?
- **Options:**
  - **A.** Add one helper in `mkc-api` that takes the locked plan and the visibility and returns `Ok(())` or the typed `plan-required` error. Both starts call it. Existing build tests and the session tests cover both callers. Effort: Small.
  - **B.** Keep the two copies. Effort: Small.
- **Left out:** `Entitlements::require_private_projects`, because it gates a visibility change and reads the plan a second time beside the locked read.
- **Wider fix:** A. One helper removes the second copy.
- **Previous examples:** None found.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because it changes the build service outside this branch's diff.
