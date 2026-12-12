# Drop the rollout compatibility tables

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-12, from the branch `calummoore/add-login-cli-browser-bnbo`, review finding 19.
- **Location:** `crates/mkc-db/migrations/202612111530_api_keys/up.sql` and `crates/mkc-db/migrations/202611061200_desktop_grants/`.
- **Reason:** The previous API release reads `project_tokens` and `desktop_grants` during the rollout of the OAuth login change and after a rollback, so they can go only after a later release deploys.

- **Terms:**
  - **Previous release:** the API image that ran before the OAuth login change deployed. A failed rollout restarts it on the new schema.
  - **Compatibility view:** the `project_tokens` view over `api_keys` that the OAuth login change added, so the previous release can still read and write project tokens.
- **Background:**
  - The OAuth login change replaced project tokens with API keys and desktop grants with OAuth logins.
  - The database migration keeps a `project_tokens` view over `api_keys` and keeps the `desktop_grants` table, so the previous release keeps publishing, desktop sign-in and authentication pruning during the rollout and after a rollback.
  - No code of the new release reads either object.
- **Task:** In a release after the OAuth login change has deployed to production, add a migration that drops the `project_tokens` view and the `desktop_grants` table, with a `down.sql` that restores both. Remove the README rows in `crates/mkc-db/README.md` that name them, and the store pruning of `desktop_grants` if any remains.
- **Impact if no action:** Two unused schema objects stay, and the compatibility view keeps a write path that only a release that can no longer run uses.
- **Needs:** The OAuth login change deployed to production, so that no rollback target reads the objects.
- **Done when:** No migration after this one creates or reads `project_tokens` or `desktop_grants`, and `crates/mkc-db/README.md` names neither.
