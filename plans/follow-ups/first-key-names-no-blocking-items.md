# The First Key steps name no blocking items

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the branch `calummoore/agents-panel-m46-mokly-credit-holds-mjjo`, a problem outside the scope that the check of review finding 1902 found.
- **Location:** `docs/ops/mokly-keys.md:38-60` ("First Key", whose step 5 sets `moklyCredits.enabled`).
- **Reason:** The runbook is outside the diff of the branch that found the problem, and no turn runs on Mokly credits yet.

- **Terms:**
  - **Mokly credits:** model use that Mokly's own Anthropic key pays for, within a Team workspace's pool and overage room or a Free member's trial credit.
  - **Stable overlay:** the Helm values of a stable environment under `infra/helm/mokly-cloud/environments/`, where `moklyCredits.enabled` turns Mokly credits on.
- **Background:**
  - "First Key" in `docs/ops/mokly-keys.md` lists the steps that put the first Anthropic key of an environment in place. Step 5 sets `moklyCredits.enabled` to `true`, and step 6 promotes the environment.
  - Some follow-up items must land before Mokly credits are turned on, because Mokly would pay without a bound until they do: `plans/follow-ups/running-holds-leave-their-credits.md` and `plans/follow-ups/workspace-delete-drops-running-holds.md`.
  - The agents panel plan, `plans/agents-panel.md`, names these items under "After the merge", but the plan goes when its work merges into `main`.
- **Problem:** No step of "First Key" names the items that must land before step 5, so an operator who follows the runbook can turn Mokly credits on while they are open.
- **Impact if no action:** An operator turns Mokly credits on with known holes in the bound of Mokly's spend, and a workspace owner can make Mokly pay past the credits.
- **Root question:** How does the operator who turns Mokly credits on know which work must land first?
- **Options:**
  - **A.** Add a step before step 5 that names each item that must land first, by its file, and says to stop while one is open. Remove a name when its item lands. Effort: Small.
  - **B.** A chart check that refuses `moklyCredits.enabled` while a file of such an item exists. It is a new gate, so it waits for the user, and it ties the chart to plan files. Effort: Small.
- **Left out:** A line in the plan only, because the plan goes at its merge into `main`, and the operator reads the runbook.
- **Wider fix:** B, blocked, because it adds a gate that only the user can add.
- **Previous examples:** Step 4 of "First Key", which already names a precondition: `agentLogins.enabled` must be `true`.
- **Related:**
  - `plans/follow-ups/running-holds-leave-their-credits.md` and `plans/follow-ups/workspace-delete-drops-running-holds.md`: the items that the new step names; each one removes its name when it lands.
  - `plans/follow-ups/leaked-secrets-have-no-fast-path.md`, a weak link: it cites `docs/ops/mokly-keys.md:72-79`, which move when A adds a step.
- **Recommendation:** A. The operator sees the precondition where step 4 already names one.
- **Action:** fix after merge, apply A, because the runbook is outside the diff of the branch that found the problem, and Mokly credits stay off until an operator follows it.
