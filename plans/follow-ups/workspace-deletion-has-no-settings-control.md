# Workspace deletion has no settings control

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-10, from the unchecked post-merge task of the deleted plan `plans/privacy-retention-alignment.md`, in the change that pointed `AGENTS.md` at the shared skills.
- **Location:**
  - The contract: `docs/protocol/cloud/site-legal.md:90-92`, `docs/protocol/cloud/settings-dialog.md:32-34`, `docs/protocol/cloud/product-accounts-and-roles.md:131-132`, and `docs/protocol/cloud/product-mockups-settings.md:31`.
  - The Terms: `apps/site/src/content/legal/terms.md:198-199`.
  - The mockups: `docs/mockups/src/screens/product/settings/workspace-pane.tsx` and `docs/mockups/src/screens/product/settings/danger-pane.tsx`.
  - The app: `packages/app/src/settings/panes/workspace-pane.tsx` and `packages/app/src/settings/panes/danger-pane.tsx`.
  - The API: the operation `deleteWorkspace` in `docs/api/openapi.json`.
- **Reason:** The privacy retention change chose contact-based deletion first and left the product flow to a separately designed change.

- **Terms:**
  - **Settings dialog:** the one dialog of the app whose panes hold the settings of the account, the workspace, and the project, as `docs/protocol/cloud/settings-dialog.md` says.
  - **Danger pane:** the settings pane that deletes a project. It shows the consequences, asks for the project name, and offers Delete project.
- **Background:**
  - The API already deletes a workspace. `DELETE /v1/workspaces/{workspaceId}`, the operation `deleteWorkspace` of `docs/api/openapi.json`, takes the body schema `DeleteProject`, which needs `confirmationName` and `version`. It cancels a live subscription first.
  - Its error reasons are `csrf-rejected`, `internal-error`, `not-found`, `operation-unavailable`, `payload-too-large`, `permission-denied`, `session-expired`, `unauthenticated`, `unavailable`, `validation-failed`, and `version-conflict`. Unconfigured billing returns `operation-unavailable`, and a provider outage returns `unavailable` and leaves the workspace unchanged.
  - `docs/protocol/cloud/product-accounts-and-roles.md:131-132` says that only owners delete a workspace.
  - For a Team workspace, the confirmation adds the copy of the "Delete workspace on Team" row of `docs/protocol/cloud/billing.md:116`: "Team ends now. There is no refund for the remaining days. Your final invoice includes this period’s seat changes and the overage Stripe received." Decision 3753 A of 2026-12-11, by Cal, settled that copy.
  - `docs/protocol/cloud/persistence-boundaries.md:129-132` says that workspace deletion succeeds with published builds, and that it removes the builds and the publications with their workspace.
  - The app does not call the operation. Only its generated client `packages/app/src/api/generated/schema.ts` names it.
  - Project deletion is the model. `docs/protocol/cloud/settings-dialog.md:32-34` keeps it as its own danger pane: the pane is the confirmation, and its typed name is the deliberate friction. `docs/protocol/cloud/product-mockups-settings.md:31` lists its mockup, `product/settings/danger`.
  - `docs/protocol/cloud/site-legal.md:90-92` says that the Terms direct workspace deletion to `hello@mokly.ai` until a reviewed self-service settings flow exists. `apps/site/src/content/legal/terms.md:198-199` says this. The Privacy Policy names no deletion path.
  - The privacy retention change, PR #85 of the old private `mokly-ai/mokly-cloud` repository, merged on 2026-11-06. It chose contact-based workspace deletion until a separately designed product flow exists. Its plan kept this task: "Design workspace deletion as a settings pane, update desktop/mobile mockups and then expose the already-supported API operation through the app."
- **Task:**
  1. Design workspace deletion as a settings pane for owners only, as the plan task says, on the model of the project danger pane. Draw it in the desktop and the mobile mockups under `docs/mockups`, with its states: the empty confirmation, the wait, each error reason of the operation, and the result. Add it to `docs/protocol/cloud/product-mockups-settings.md`.
  2. Get the user's approval of the mockups and of the copy, under `docs/protocol/cloud/product-copy.md`.
  3. Add the pane to `docs/protocol/cloud/settings-dialog.md`. Change `docs/protocol/cloud/site-legal.md:90-92` and the Terms at `apps/site/src/content/legal/terms.md:198-199`, so that they name the settings control.
  4. Build the pane in the app beside `packages/app/src/settings/panes/workspace-pane.tsx`, on the existing operation, with its tests.
- **Impact if no action:** An owner must email `hello@mokly.ai` to delete a workspace, although the API supports it.
- **Needs:** The user's approval of the design and of the legal text.
- **Done when:** An owner can delete a workspace from a settings pane of the app, and the Terms name that control.
- **Related:**
  - [workspace-pane-mockup-lacks-role.md](./workspace-pane-mockup-lacks-role.md): the same files, the workspace pane mockup and its app pane. Neither item waits for the other.
  - [workspace-pane-failure-covers-the-pane.md](./workspace-pane-failure-covers-the-pane.md): the same files. Neither item waits for the other.
  - [cleanup-grace-wording-conflates-orphan-age.md](./cleanup-grace-wording-conflates-orphan-age.md): a weak link, the same source plan and the same legal pages. Neither item waits for the other.
  - [workspace-deletion-drops-unbilled-overage.md](./workspace-deletion-drops-unbilled-overage.md): a weak link, the same confirmation. Its option D, a cancel at the period end, changes the copy of the "Delete workspace on Team" confirmation at `docs/protocol/cloud/billing.md:116`, which the pane here shows. Neither item waits for the other.
  - [legal-pages-omit-two-providers.md](./legal-pages-omit-two-providers.md): a weak link, the same legal approval. That item names Stripe and E2B in `docs/protocol/cloud/site-legal.md` "Data And Providers" and in the Privacy Policy, and Cal approves that legal text too, so one legal review can take the Terms change of step 3 here with it. Neither item waits for the other.
  - [legal-text-drops-rule-conditions.md](./legal-text-drops-rule-conditions.md): a weak link, the same contract `site-legal.md` and the same approval of legal text. Neither item waits for the other.
  - [terms-omit-provider-purposes.md](./terms-omit-provider-purposes.md): its change of the Terms moves the same `effective` date and the same copies, so one Terms change can take both. Neither item waits for the other.

Source: [the post-merge task](https://github.com/mokly-ai/mokly/blob/4f7d66430ad0bc9818c46c6fb4b589fa07716708/plans/privacy-retention-alignment.md?plain=1#L375-L394) of the deleted plan.
