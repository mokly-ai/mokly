# A widened Billing route loses its page

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from the documentation of the way back from the Billing pane, on `calummoore/public-private-choice-95pl`.
- **Location:** `packages/app/src/settings/layer-address.ts`, the wide hand-over of a durable settings route. The rule is the URL grammar paragraph of `docs/protocol/cloud/settings-dialog.md`, which starts "On desktop these routes redirect".
- **Reason:** The fix adds behaviour that no requirement covers, so it waits for Cal, and the behaviour today is the same as on `main`.
- **Category:** Product bug.

- **Terms:**
  - **Billing pane:** the Billing page of the settings dialog. On a wide screen it is a modal over the page. On a compact screen it is a full-screen route, `/{workspace}/-/settings/billing`, that replaces the page.
  - **Opening record:** the page that the browser tab saves each time the Billing pane opens over a product page: the path, its own query, the dialog's keys beside it, and the page's title. It lapses after one hour. `packages/app/src/settings/billing-return.ts` holds it.
  - **Hand-over:** on a wide screen, a durable settings route opens the dialog over the project's viewer, or over the workspace's default page when the scope names no project.
- **Background:** On a compact screen, a setup form or a viewer card's **Open billing** opens the full-screen Billing route, and the tab saves the opening record. Cal chose on 2026-12-08 that the route's back control returns to that page. A Checkout landing with a Checkout record that holds a page also returns to it, on both widths.
- **Problem:** When the window becomes wide while the Billing route is open, and before Checkout starts, the hand-over opens the dialog over the project's viewer or the workspace's default page, not over the page that the route replaced. The opening record holds that page, but the hand-over does not read it.
- **Impact if no action:** The reader who widens the window must find the setup form or the viewer card again. A setup form's draft keeps its answers.
- **Root question:** When the screen becomes wide, where does a Billing route that replaced a page send the reader?
- **Options:**
  - **A.** Change nothing. The hand-over stays as on `main`. Effort: Small.
  - **B.** When a live opening record names this visit's page, the wide hand-over opens the dialog over that page, as a Checkout landing does. Add one sentence to the URL grammar paragraph of `settings-dialog.md`, one case in `layer-address.ts`, and one browser test that widens the window on the route. Effort: Small.
- **Left out:** Locking the layout while the route is open, because it changes the product's responsive behaviour on every screen.
- **Wider fix:** B, because one rule then holds for every route that replaced a page.
- **Previous examples:** A Checkout landing lost its page the same way when the window widened during the confirmation, until the per-Checkout record of 2026-12-08 kept it.
- **Recommendation:** B. The opening record already holds the page, so the fix is one case.
- **Action:** ask the user, because B adds behaviour that no requirement covers.
