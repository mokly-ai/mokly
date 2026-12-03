# Signed-in home redirect production smoke

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from branch `calummoore/mokly-dashboard-for-logged-in-users-f68s`, the unchecked post-merge task of its plan.
- **Location:** None.
- **Reason:** Only the deployed production origin serves the site and the app together, so the whole flow cannot run before the merge.

- **Terms:**
  - **Signed-in key:** the `localStorage` key `mokly.signed-in` with the value `1`, which the app writes while it is signed in and removes on sign-out.
  - **Signed-in island:** the script in the head of the site home, `apps/site/src/components/signed-in-island.js`, which reads the key.
- **Background:** The site home sends a signed-in reader who arrives from outside the site to `/dashboard`, as `docs/protocol/cloud/marketing-site.md#signed-in-readers` says. Before the merge, the site preview checked the island alone with a key set by hand, and logic tests checked the app's key writes. A PR site preview (`pr-N.mokly-site.pages.dev`) and an app preview (`*.preview.mokly.ai`) are on different origins, so neither shows the whole flow.
- **Task:**
  1. Open `https://mokly.ai/sign-in` in a fresh browser profile and sign in.
  2. Type `https://mokly.ai` in the address bar. Expect `/dashboard`, with no flash of the marketing home.
  3. From the dashboard, open Docs in the account menu, then press the site's brand. Expect the marketing home.
  4. Sign out. Type `https://mokly.ai` again. Expect the marketing home.
- **Impact if no action:** A deployment difference, such as a header that strips the referrer or a cache that serves an old home, could break the redirect without a sign.
- **Needs:** The merged change deployed to production, and a production account.
- **Done when:** Each of the four steps shows the expected page.
