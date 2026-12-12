# The window's Upgrade to Team leads nowhere

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, on the branch `calummoore/public-private-choice-95pl` (pull request 817), when Cal asked where the desktop window's **Upgrade** on a setup form leads.
- **Location:** `docs/mockups/src/screens/product/settings/billing-plans.tsx:200-208`, the Billing pane's **Upgrade to Team**, which has no `to` link. The window drawing is `product/settings/billing/desktop`.
- **Reason:** The drawing is on `main` unchanged, and the branch that found the gap changes only the setup forms' **Upgrade**.
- **Category:** Mockup.

- **Terms:**
  - **Mockup catalogue:** the design spec of the Mokly Cloud screens under `docs/mockups`. Each action links to the drawing of what the reader sees next.
  - **Window drawing:** a drawing of the desktop app's window, where actions that open Stripe or GitHub carry the external glyph and open in the system browser.
- **Background:** In the Billing pane, **Upgrade to Team** starts Stripe Checkout. In a browser tab the tab leaves for Stripe, and Stripe's landing returns to the Billing pane, which confirms the plan. In the desktop window, Checkout opens in the system browser, the window stays on the pane, and the pane reads the plan again on focus (`docs/protocol/cloud/desktop-app.md`, the Billing section). On 2026-12-10 the setup forms' window **Upgrade** got a link to the window drawing of the form after the plan reads Team.
- **Problem:** The Billing pane's **Upgrade to Team** links to no drawing, in the browser drawings and in the window drawing. A reader of the catalogue cannot follow it to the confirming landing or to the Team pane.
- **Screenshot:** None taken. The button draws normally; the gap is a missing link that a screenshot cannot show.
- **Impact if no action:** The catalogue's Billing flow stops at **Upgrade to Team**, while the setup forms' **Upgrade** leads to the next drawing.
- **Root question:** Where does the catalogue's **Upgrade to Team** lead, in the browser and in the window?
- **Options:**
  - **A.** Link the browser **Upgrade to Team** to `product/settings/billing/confirming`, and the window's to the Team pane drawing that the window shows after its focus read. Add a test that asserts both links. Effort: Small.
  - **B.** Change nothing. Effort: Small.
- **Left out:** A drawing of Stripe's own page, because the catalogue draws only Mokly's screens.
- **Wider fix:** None, because one control draws this button.
- **Previous examples:** The setup forms' **Upgrade**, which links to the Checkout landing in a browser and to the window's Team drawing since 2026-12-10.
- **Related:** `plans/follow-ups/upgrade-title-lost-after-wide-landing.md`, the same Checkout landing.
- **Recommendation:** A. Every action of the catalogue then leads to what the reader sees next.
- **Action:** fix after merge, apply A, because the drawing is on `main` unchanged.
