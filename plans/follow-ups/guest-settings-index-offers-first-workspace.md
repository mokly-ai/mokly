# Compact Settings loses the guest's project

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-27, from a finding check of the review of the branch `calummoore/adding-new-workspace-not-possible-8n58`.
- **Location:** `packages/app/src/settings/dialog-host.tsx`, `packages/app/src/settings/routes.ts`, `packages/app/src/settings/scope.ts`, and [Sections and panes](../../docs/protocol/cloud/settings-dialog.md#sections-and-panes).
- **Reason:** The compact route loses the guest's project. Fix that navigation in its own branch.
- **Category:** Product bug.

- **Terms:**
  - **Project-only guest:** a reader who can open their granted projects but belongs to no workspace, so they cannot read workspaces.
  - **Settings index:** the first pane of the settings dialog. It lists the sections and panes that the reader can reach.
- **Background:** A project-only guest can open Settings over their project. The wide dialog lists the guest's Project panes, as `packages/app/src/_tests_/settings/project-guest.spec.ts` checks. On 2026-12-12 the index adopted the rule that it always lists the available panes. The You section is present even when the reader has neither a workspace nor a project. The first-workspace action is separate. Both options preserve these rules. Draw the guest index in the catalogue and test the guest's Project links on a compact screen.
- **Problem:** On a compact screen, `dialog-host.tsx` sends the index to `/settings` without the open project's address. For that unscoped route, `scope.ts` resolves a default project only from a workspace. A project-only guest sees the You panes and the first-workspace action. The Project section is missing.
- **Screenshot:** The compact index opened over a granted project shows the You section and **Create workspace**. The Project section is missing.
- **Impact if no action:** The guest cannot reach the project's settings through the compact index.
- **Root question:** How does the compact Settings index keep the project the guest opened it from?
- **Options:**
  - **A.** Carry the open project to the compact index as a query value. Resolve it through the existing project read in `scope.ts`, and keep the value when returning from a pane. Effort: Small.
  - **B.** Add a project-scoped address for the compact index. Use it from the viewer and from the project panes. This adds a route for the same index. Effort: Medium.
- **Left out:** A copy change leaves the Project section out of the index.
- **Wider fix:** A. The index can resolve the open project from its own address and use `availablePanes` for every link.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/viewer-projects-without-workspaces-lacks-mockup.md`: the same reader, in the viewer with no workspace. Its option A sends that reader to `/new`, which this item calls the defect.
  - `plans/follow-ups/phone-drafts-lost-in-settings.md`, same code: its option C opens phone settings over the mounted viewer. That removes the compact hand-over in `dialog-host.tsx`, which A here changes to keep the project. Whichever branch comes second checks a guest's compact Settings again.
- **Recommendation:** A. It gives the guest the section that the protocol promises, on every screen size.
- **Action:** fix after merge, apply A, because it is a separate defect on `origin/main` that needs its own branch.
