# Two dashboard rows match a guest

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from an outside-the-scope note of the round 3 review of the branch `calummoore/adding-new-workspace-not-possible-8n58`, corrected by the fresh check of its new items.
- **Location:** `docs/protocol/cloud/product-navigation.md:136` (the row "`/dashboard`, no workspace") and `:148` (the row "`/dashboard`, a last opened project"), `docs/protocol/cloud/product-accounts-and-roles.md:25-27`, `packages/app/src/navigation/destinations.ts:52-74` (`resolveHome`).
- **Reason:** Both rows are the same on `origin/main`, so the fix belongs to a separate branch.
- **Category:** Docs or spec.

- **Terms:**
  - **Project-only guest:** a reader with project grants and no workspace.
- **Background:** `resolveHome` decides where `/dashboard` goes. It first reads the project that the device remembers, and opens it when the reader can still open it. Only then does it look at the reader's workspaces. The rule in force for the remembered project is in `docs/protocol/cloud/web-app.md:128-130`.
- **Problem:** The resolution table lists "`/dashboard`, no workspace → `/new`" at line 136 before "`/dashboard`, a last opened project → that project's viewer" at line 148, and both rows match a guest with no workspace and a remembered project. `product-accounts-and-roles.md:25-27` also says `/dashboard` sends any signed-in reader with no workspace to `/new`.
- **Screenshot:** None, because the problem is table text.
- **Impact if no action:** A reader of the protocol cannot tell which row wins, and the workspace step's Back, which relies on the order, looks unsupported.
- **Root question:** Which destination does `/dashboard` give a reader who has no workspace but can open a remembered project?
- **Options:**
  - **A.** Move the row at `:148` above the row at `:136`, and make the accounts sentence say "with no workspace and no last opened project they can open". Cost: two small edits. Effort: Small.
  - **B.** Narrow the row at `:136` to "no workspace and no last opened project the reader can open", and change the accounts sentence the same way. Cost: a longer cell in a wide table. Effort: Small.
- **Left out:** Only two approaches are real, because `web-app.md` already states the order, so the table only needs to agree with it.
- **Wider fix:** None, because the `documentation` skill already requires that docs agree with the requirement in force.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/workspace-step-back-can-loop.md`: the same code path.
  - `plans/follow-ups/install-step-back-opens-new-workspace.md`: it edits the same table and sends Back to `/dashboard` under its option B.
  - `plans/follow-ups/guest-settings-index-offers-first-workspace.md`: the same project-only guest.
- **Recommendation:** A. The table then reads in the order `resolveHome` checks.
- **Action:** fix after merge, apply A, because the rows predate that branch.
