# Workspace deletion can leave earlier overage invoices unpaid

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the Milestone 19 review of workspace deletion.
- **Location:** `crates/mkc-billing/src/lifecycle.rs`, `docs/protocol/cloud/billing-plan-gates.md`, and `docs/protocol/cloud/persistence-boundaries.md`.
- **Reason:** Keeping a Stripe subscription live after deletion changes the deletion contract and requires billing records to outlive the workspace.
- **Category:** Product bug.

- **Terms:** Finalization grace is the time Stripe keeps a renewal invoice in draft after its period ends.
- **Background:** Immediate deletion closes new overage and gives due reports one send. It cancels the subscription with `invoice_now=true` and `prorate=false`. The final invoice bills the current period's retained usage. Mokly absorbs the unsent reports and the workspace cascade removes its queue.
- **Problem:** Stripe stops automatic advancement on draft and open invoices for a canceled subscription. The immediate final invoice does not resume an earlier renewal invoice still in its grace window or an earlier unpaid invoice.
- **Impact if no action:** Overage from an earlier period can stay unpaid after the owner deletes the workspace.
- **Root question:** How should an immediate workspace deletion handle earlier Stripe invoices?
- **Options:**
  - **A.** Keep immediate cancellation and have the operator inspect and resume collection of each eligible earlier invoice. Effort: Medium.
  - **D.** Delete the workspace immediately and cancel the Stripe subscription at period end. Retain the minimum customer and report records for delivery until then. Use Stripe's normal renewal and final invoice path. Effort: Large.
- **Wider fix:** D lets each billing period take the same settlement path.
- **Previous examples:** The Stripe cancellation guide describes the draft and open invoice behavior.
- **Related:**
  - `plans/follow-ups/workspace-deletion-drops-seat-prorations.md` tracks pending seat items.
  - `plans/follow-ups/late-overage-reports-miss-the-invoice.md` tracks comparing provider acknowledgements with invoice totals.
- **Recommendation:** D. It preserves the earlier invoices and lets the owner leave immediately.
- **Action:** Ask the user before changing the timing of Stripe cancellation or the retention of billing records.

Verify the current immediate final invoice in Stripe test mode with `docs/ops/billing-smoke.md`. Stripe documents the individual cancellation parameters and the automatic advancement behavior here: <https://docs.stripe.com/billing/subscriptions/cancel>.
