# Member workspace drawing shows edit controls

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the branch `calummoore/adding-agents-panel-plan-brrd`, found while the Milestone 23 mockup fixes of the agents panel hid Billing from member drawings.
- **Location:** `docs/mockups/src/entries/product/settings/workspace/plan-member.mockup.tsx`, `docs/mockups/src/screens/product/settings/workspace-pane.tsx:225-240`, `docs/protocol/cloud/settings-dialog.md:128-134`.
- **Reason:** The drawing is not part of the agents panel work, so a separate branch fixes it.

- **Terms:**
  - **Workspace pane:** the settings pane that names the workspace and shows its plan and projects.
  - **Member:** a workspace member who is not an owner or an admin.
- **Background:** The cloud mockup catalogue draws each settings pane for each role. `settings-dialog.md` says that members and reviewers see read-only Workspace and Project panes, with no destructive or credential actions. The drawing `product/settings/workspace/plan-member` shows the Workspace pane on the Free plan as a member reads it.
- **Problem:** That drawing gives the member an editable workspace name, Save changes, and Create project. The rule says that a member's Workspace pane is read-only. The mockup session of the agents panel found this on 2026-12-02 and did not check the app's behaviour.
- **Impact if no action:** A reader of the drawing can think that members rename the workspace, and the app can copy the wrong controls from it.
- **Root question:** What does a member see on the Workspace pane?
- **Options:**
  - **A.** Draw the member's Workspace pane read-only: the name as a fact, and no Save changes. Keep Create project only if the docs give members that action. Effort: Small.
  - **B.** Change `settings-dialog.md` to give members these controls, if the app already does. Effort: Small.
- **Left out:** No third approach, because the drawing and the rule must agree, and one of them changes.
- **Wider fix:** None. The app-parity check already compares drawn labels with the app.
- **Previous examples:** `plans/follow-ups/workspace-pane-mockup-lacks-role.md`.
- **Related:** `plans/follow-ups/workspace-pane-mockup-lacks-role.md`, the same pane, which lacked a role.
- **Recommendation:** A. The protocol rule is in force, and the drawing should follow it unless the app shows otherwise.
- **Action:** fix after merge, apply A, because the fix is outside the scope of the agents panel branch.
