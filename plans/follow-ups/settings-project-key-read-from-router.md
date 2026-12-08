# Settings reads its scope keys from the router

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Low. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-25, from branch `calummoore/header-bar-loading-issue-mqph`, review round 1. On 2026-12-08 a fresh check found that closing the dialog keeps `settingsProject`, and the item changed with that fact.
- **Location:** `packages/app/src/settings/dialog-host.tsx:78-79`, where the dialog reads `settingsProject` and `workspaceId` from the router params, and `:77`, where it reads `settings` from the address. The dialog's keys are `dialogKeys` in `packages/app/src/settings/routes.ts:13`, and closing removes the keys of `settingsKeys` at `:10`, through `pageBeneath` and `queryWithoutSettings` at `:112-120`.
- **Reason:** The branch fixes a route remount and does not change how the settings dialog finds its project, so this fix needs its own branch.

- **Terms:**
  - **`settingsProject`:** the query key with which an account or onboarding route names the project that the settings dialog opens for.
  - **Router params:** the values that `useGlobalSearchParams` of Expo Router returns. They come from the router's navigation state, not from the address bar.
- **Background:**
  - The app owns the query of the address, as `docs/protocol/cloud/web-product-shell.md:42-47` says. It writes query-only changes with `pushState` and `replaceState`, and the router does not see them.
  - `SettingsDialogHost` reads `settings` from the address, but it reads `settingsProject` and `workspaceId` from the router params. `workspaceId` is a query value on the install step, `/install?workspaceId=…`, which `installStepPath` builds at `packages/app/src/navigation/paths.ts:31`.
  - Closing the dialog removes only `settings`, because `settingsKeys` holds only that key. No code removes or changes `settingsProject` or `workspaceId`, so the address keeps both after the dialog closes.
- **Problem:** The router params can lag the address, because the app writes query-only changes without the router. A query-only write that changes or removes `settingsProject` or `workspaceId` would then leave the router's old value, and the dialog would use it. Today no write changes either key, so nobody found a path where the two differ.
- **Impact if no action:** None found today. A later write that changes either key would open the dialog for a scope that the address does not name. No reader report exists.
- **Root question:** Where does the settings dialog read the query values that name its scope?
- **Options:**
  - **A.** Read `settingsProject` from the address, with `readQuery(search)`, as the dialog already reads `settings`. Keep the router params for the path values. `workspaceId` stays a router read. Effort: Small.
  - **B.** Do A, and read every query value of the dialog, `workspaceId` included, through one helper that takes the address search. Effort: Small.
- **Left out:** Route the dialog's query writes through the router. That is the open item `app-writes-query-history-itself.md`.
- **Wider fix:** B, because one helper keeps every query read on the address.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/app-writes-query-history-itself.md`, the same cause. It asks whether the app or the router writes query-only address changes. If the router takes the writes, its params can no longer keep a key that the address dropped.
  - `plans/follow-ups/same-page-writes-rebuild-the-whole-query.md`, the same component, `SettingsDialogHost` in `dialog-host.tsx`. Its option A turns the dialog's writes at `:131` and `:184` into query edits. A query edit that changes `settingsProject` or `workspaceId` would make the stale router read show, so fix this item first or in the same branch.
  - `plans/follow-ups/delayed-checkout-offers-upgrade-again.md`, the same Close. Its option E makes Close remove `checkout` too, so the Background sentence that closing removes only `settings` changes with it. E removes neither `settingsProject` nor `workspaceId`, so it does not start the router lag of this item.
- **Recommendation:** B. The dialog also reads `workspaceId` from the router, so one helper moves both query reads to the address for the cost of A. The item first recommended A, on the claim that the dialog read no other query value from the router.
- **Action:** fix after merge, apply B, because the remount fix does not touch these reads.
