# Upgrade title lost after a wide landing

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from the build of the setup forms' **Upgrade** on the branch `calummoore/public-private-choice-95pl` (pull request 817).
- **Location:** `packages/app/src/settings/dialog-opening.ts:74`, where the dialog records the page beneath the Billing pane with no title, and `packages/app/src/settings/billing-return.ts:192`, where the compact way back reads the title from that opening record.
- **Reason:** Only a reader who narrows the window after a wide Checkout landing meets it, and the form keeps its saved answers.
- **Category:** Product bug.

- **Terms:**
  - **Upgrade:** the owner's button on a setup form (the repository step or the CLI form) when the workspace is on Free and Private is chosen. One press starts Stripe Checkout. It replaced **Open billing** there on 2026-12-09, at the request of Cal, the maintainer of Mokly.
  - **Opening record:** the page beneath the Billing pane that the browser tab saves when the pane opens over a product page, with the page's title when the control that opened it gave one.
  - **Checkout record:** the page that one Checkout returns to, saved when Checkout starts. **Upgrade** saves the form's address and its title in it (`packages/app/src/components/checkout-upgrade.tsx`).
  - **Way back:** the first control of the compact Billing route's bar. It returns to the recorded page and names it by the page's title. A page with no known title keeps **Settings**.
- **Background:** Since **Upgrade** skips the Billing pane, no control opens the pane over a setup form any more. The Checkout landing then opens the pane over the form on a wide screen, and the dialog makes an opening record of that page without a title. On a compact screen the way back names its page from the opening record.
- **Problem:** After a wide landing confirms Team over the form, narrowing the window turns the dialog into the compact Billing route, and its way back reads **Settings**, not **Choose a repository** or **Publish with the CLI**. A temporary probe test found only the links "Skip to content" and "Settings" in the bar.
- **Screenshot:** None, because the probe logged the links as text.
- **Impact if no action:** The reader returns to the settings index, not to the form. The form's saved answers survive, and the browser's own Back returns to the form.
- **Root question:** How does a page that started a Checkout keep its title for later visits of the Billing route?
- **Options:**
  - **A.** When the dialog records a page, take the title from a live Checkout record of the same page, and add a browser test that narrows the window after a wide landing and expects the form's title in the bar. Effort: Small.
  - **B.** Make **Upgrade** also write an opening record of the form with its title, with no dialog open. This changes what the opening record means: a page beneath an open pane. Effort: Small.
  - **C.** Change nothing. The rule that a page with no known title keeps **Settings** (`docs/protocol/cloud/settings-dialog.md`, the compact way back) covers it. Effort: Small.
- **Left out:** None.
- **Wider fix:** A, because every page that starts a Checkout then keeps its title through the landing.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/untitled-billing-visit-untested.md`, the same title rule of the way back. `plans/follow-ups/delayed-checkout-offers-upgrade-again.md`, the same landing.
- **Recommendation:** A. It reuses the title that the tab already holds.
- **Action:** fix after merge, apply A, because only narrowing the window after a wide confirmation triggers it.
