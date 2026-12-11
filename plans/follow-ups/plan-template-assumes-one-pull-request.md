# Plan template assumes one pull request

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-11, from the branch `calummoore/agents-panel-m22-first-pull-request-into-m898`, review finding 4008: option D of its check, the blocked wider fix. The same branch applied option A of the finding before the merge.
- **Location:** `skills/plans/templates/plan.md:61` (the heading of the last milestone) and `:63` (its line `Depends on: every other milestone`) and the case "The work spans more than one pull request" of `skills/plans/references/deleting-a-plan.md:21-22`, in the shared skills repository `Firna-AI/skills`, at its commit `434e9f0`. None in this repository.
- **Reason:** The fix changes the shared `plans` skill, which applies to every repository that uses it, so the user decides.

- **Terms:**
  - **`Depends on:` line:** the line of each plan milestone that names the milestones it needs. The `delegating` skill starts a milestone only when each milestone that it names is complete.
- **Background:**
  - The plan template gives the last milestone, the one that verifies, commits, reviews and opens the pull request, the line `Depends on: every other milestone`.
  - `references/deleting-a-plan.md` allows work that spans more than one pull request: each earlier pull request keeps the plan, and the last one deletes it. It gives no form for the milestone of an earlier pull request.
  - The agents panel plan, `plans/agents-panel.md`, ends with two pull requests into `main`, as Cal chose on 2026-12-11 (decision 3400 A): the first merges the code with every agent switch off, then the live proof runs on the merged code, and the last pull request deletes the plan. The milestone of the first pull request kept the template form "every other milestone except" the proof, so it also depended on the last milestone, which depends on the proof: a cycle. Its text also said that every milestone except the proof was complete, while the last milestone was open. Review finding 4008 of 2026-12-11 found both, and the fix of that day wrote "every other milestone except" the proof and the last milestone.
- **Problem:** The template form of the last milestone assumes one pull request, so a plan that ends with more than one pull request copies a `Depends on:` line that makes a cycle.
- **Impact if no action:** The next plan that spans two pull requests can give its first pull request milestone a dependency that a reader cannot meet, and a completion claim that is false.
- **Root question:** How does the `plans` skill give the milestone of each pull request its dependencies when a plan ends with more than one pull request?
- **Options:**
  - **A.** Change nothing, and rely on the plan review. Cost: the cycle came through the review of the plan once. Effort: Small.
  - **D.** Change `templates/plan.md` and the multi-PR case of `references/deleting-a-plan.md`. Say that "every other milestone" is only for the last milestone. Say that the milestone of an earlier pull request names each later milestone as an exception, and that each pull request milestone has the commit-and-push, review and pull request TODOs. One skills pull request can carry it with `plans/follow-ups/plan-template-lacks-status-line-slot.md`. Cost: a change of a shared skill, which only the user changes. Effort: Small.
- **Left out:**
  - A check that finds a cycle in the `Depends on:` lines: the `testing` skill says that plans get no test, and the `plans` skill gives this check to a plan review.
  - A release-order section in each plan: the order already stands in the status paragraph, the decision and the `Depends on:` lines, so the section adds one more copy and leaves the false sentence.
- **Wider fix:** D. It prevents the class in each plan that spans more than one pull request.
- **Previous examples:** The milestone of the first pull request of the agents panel plan, review finding 4008 of 2026-12-11, described above.
- **Related:**
  - `plans/follow-ups/plan-template-lacks-status-line-slot.md`: the same template file. One skills pull request can carry both.
  - `plans/follow-ups/plan-hand-offs-go-stale.md`: a weak link, live plan text that a later change makes false.
- **Recommendation:** D. It gives the skill the form that the multi-PR case of `deleting-a-plan.md` already allows.
- **Action:** decide after merge, because D changes the shared `plans` skill, which only the user changes, and the agents panel plan already has the right line.
