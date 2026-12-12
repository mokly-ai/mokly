# Parity skips pane facts and external links

- **Severity:** Low (estimate). **Effort:** Medium (estimate). **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-10-30, from Milestone 13N of the deleted `plans/mokly-cloud-follow-ups.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/mockups/src/_tests_/app-parity-reads.ts:40-48`, `docs/mockups/src/_tests_/control-labels.ts:6-22` and `docs/mockups/src/_tests_/app-parity-allowances.ts`.
- **Reason:** The fix widens a check, which is stricter validation, and it needs the user's approval.
- **Checked:** 2026-10-31, at commit `f568853e`. The choice is still open. `drawnLabels` still reads control labels, pending labels and state titles only. No new validation is approved.
- **Category:** Test.

- **Terms:**
  - **Parity suite:** The mockup tests in `docs/mockups/src/_tests_/app-parity.test.ts`, which compare the drawn labels and state titles with the app's.
  - **Pane fact:** A value that a settings pane shows in a fact row, such as "Your role".
- **Background:** `drawnLabels` collects control labels, pending labels and state titles. `controlLabels` reads Firna buttons and radios. Fact values and the labels of external links are not compared. That is how the Workspace pane's role fact stayed undrawn. `plans/follow-ups/workspace-pane-mockup-lacks-role.md` records that gap. The suite also skips the agent pool's rows in the Billing drawings and the limit that an admin reads as a fact. The pane computes each value of those rows from the billing read in `packages/app/src/settings/panes/billing-pool-facts.ts`, and the drawings show fixture amounts, so B can compare only their labels, which `poolCopy` in that file writes. B then adds that file to the owner entries of the Billing drawings in `docs/mockups/src/_tests_/owners/billing.ts` and `owners/agent-logins.ts`.
- **Problem:** A pane fact or an external link can differ between the mockup and the app, and no check reports it.
- **Impact if no action:** Gaps like the role fact keep appearing in panes, and only a review finds them.
- **Root question:** Which text that a screen shows must the parity suite compare?
- **Options:**
  - **A.** Keep the current scope. Gaps such as the role fact then stay for a review to find. Effort: Small.
  - **B.** Widen the comparison to fact values and external-link labels. Effort: Medium.
    - The first run reports the fact copy of every pane at once.
    - Fix the product or the drawing for each difference, or allow it with an owner. An allowance must name a file under `plans/follow-ups/`.
    - Once the role fact is drawn, the check then holds it.
- **Left out:** Compare all visible text. It would report every layout sentence that the parity rules leave to review.
- **Wider fix:** B. It finds the class instead of each case.
- **Previous examples:** `plans/follow-ups/workspace-pane-mockup-lacks-role.md`.
- **Related:**
  - `plans/follow-ups/workspace-pane-mockup-lacks-role.md`, same cause.
  - `plans/follow-ups/app-parity-unused-interpolated-values.md`, the same file: it deletes `interpolated` values that match no compared label. If B widens the comparison, a deleted value can be needed again.
  - `plans/follow-ups/access-drawing-shows-grantee-addresses.md`, same class. The parity suite does not compare the detail line of a row either, so it did not report the drawn addresses on the Access pane.
  - Row links, the same class. Until 2026-11-27 the Access drawing's grant row linked to the Members pane, but the app's row was plain, and the parity suite did not report it. B can also compare the row links of each drawing with the app's rows.
  - `plans/follow-ups/access-pane-section-title-mismatch.md`, the same class. The parity suite does not read section titles, so it did not report the different title of the Access pane's inherited section.
  - `plans/follow-ups/free-plan-drawings-open-team-billing.md`, the same class: two Free drawings link **Open billing** to a Billing drawing of Team, and no check reports it.
  - `plans/follow-ups/repository-access-drawing-shows-the-viewer.md`, the same class: a drawing differs from the app, and no check reports it. There, the drawing that the repository step's manage link opens shows the viewer beneath, while the app opens the pane over the step. Its option C checks what a linked settings drawing shows beneath and where it closes.
  - `plans/follow-ups/token-create-drawing-misses-write-states.md`, a shared fix. Its option D widens the same suite to the disabled state and the reference of each drawn write, so a choice of D there settles the scope of the check for both items.
- **Recommendation:** B. Fact rows are part of what a pane says.
- **Action:** ask the user, because B adds stricter validation, which the always-on rules leave to the user.

Source: [Milestone 13N](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-follow-ups.md?plain=1#L719-L746) of the deleted plan.
