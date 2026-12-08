# Deletion copy does not name billed seat changes

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, a problem outside the scope that the check of round 1 review finding 551 found. Narrowed on 2026-12-07 after commit `028fae9e9` changed the deletion cancel.
- **Location:** `crates/mkc-billing-stripe/src/client/billing.rs:149-160` (`cancel_subscription`), `docs/protocol/cloud/billing-plan-gates.md` (the deletion paragraph, lines 46-50), `docs/protocol/cloud/billing.md:118` (the "Delete workspace on Team" row), `apps/site/src/components/pricing/questions.ts:77`, `docs/mockups/src/screens/design/site/parts/pricing-questions-data.ts:73`.
- **Reason:** The confirmation has no app screen yet, and the copy question belongs to the screen that draws it, not to the usage pools work.
- **Category:** UX wording.

- **Terms:**
  - **Proration item:** a pending Stripe invoice item for a seat change during a period. It charges an added seat for the rest of the period, or it credits the unused time of a removed seat, on the next invoice.
- **Background:**
  - The seat worker sends each seat change to Stripe as a new quantity only, so Stripe makes proration items by its default (`docs/protocol/cloud/billing-workers.md`, "Seat Reconciliation").
  - Since commit `028fae9e9`, deleting a workspace with a live subscription cancels it with `invoice_now=true` and `prorate=false`. Stripe's cancel API, read on 2026-12-04, says that a final invoice then bills the pending invoice items. So the final invoice bills the seat changes of the last period as well as its overage. Source: <https://docs.stripe.com/api/subscriptions/cancel>.
  - `billing-plan-gates.md` says that the final invoice "bills the period's overage that Stripe holds", and the confirmation row of `billing.md` adds "Your final invoice includes the overage Stripe received this period." Neither names the seat changes.
  - The pricing page says: "Deleting the workspace ends Team at once, and the remaining days are not refunded." (`questions.ts:77` and its mockup.)
  - No app screen deletes a workspace yet. No client calls `DELETE /v1/workspaces/{workspaceId}`, and `packages/app/src/settings/panes/danger-pane.tsx` deletes projects only.
- **Problem:** The deletion copy tells the owner that the final invoice includes the overage, but not that it also bills the seats added during the period. An owner can be charged at deletion for seats the copy does not name.
- **Impact if no action:** The first screen that draws the confirmation copies text that leaves out a charge.
- **Root question:** What does the deletion confirmation say about the charges on the final invoice?
- **Options:**
  - **A.** Name both charges in `billing-plan-gates.md`, in the `billing.md` confirmation row, and in the pricing answer, for example "Your final invoice includes this period's seat changes and the overage Stripe received.", following `docs/protocol/cloud/product-copy.md`. Effort: Small.
  - **B.** Change nothing, and let the screen that draws the confirmation settle the words. Effort: Small.
- **Left out:** A change of the cancel itself, because commit `028fae9e9` already bills the seat changes; only the copy is open.
- **Wider fix:** None. The `product-ui` copy rules already cover a confirmation that names its outcome.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/workspace-deletion-drops-unbilled-overage.md`: the same deletion flow. Its option D, a cancel at the period end, would change what the final invoice bills, and so this copy.
- **Recommendation:** A. The owner sees each charge before the deletion.
- **Action:** ask the user, because the confirmation copy is user-facing text that no protocol line states for seat changes.
