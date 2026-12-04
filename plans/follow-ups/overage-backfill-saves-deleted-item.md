# Overage backfill can save a deleted item

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from `calummoore/agents-panel-m19-usage-pools-and-overage-s8ao`, item 2 of the docs check.
- **Location:** `crates/mkc-billing/src/seats/overage_item.rs`, functions `add_overage_item`, `reconcile_overage_item` at `:82-108`, and `reconcile_provider_details` at `:21-51`. Also `crates/mkc-billing/src/worker/plan.rs:58-63`, `crates/mkc-billing/src/worker/reconcile.rs:109`, and `crates/mkc-store-pg/src/billing_subscription.rs:118-121`.
- **Reason:** Only a manual deletion of the item in the Stripe Dashboard within one day of the backfill causes it, and no Team workspace bills overage yet.

- **Terms:**
  - **Metered item:** the one subscription item of the agent overage price, with no quantity, that bills a Team workspace's overage on the next invoice.
  - **Backfill:** the step of the seat worker that adds the metered item to a live subscription that has none.
- **Background:**
  - Checkout adds the metered item to a new Team subscription. For a live subscription that lacks it, the seat worker creates it with the fixed idempotency key `agent-overage-item:{subscription}:{price}` and saves the returned item ID on the subscription row. Stripe answers a repeated idempotency key with its first response for at least 24 hours.
  - A webhook for the subscription clears the stored item ID when Stripe holds no metered item. `normalize`, at `crates/mkc-billing/src/worker/plan.rs:58-63`, then finds no item, and `crates/mkc-billing/src/worker/reconcile.rs:109` saves `None`.
  - The seat worker backfills only a row with no item ID, in `reconcile_provider_details` at `overage_item.rs:23-29`. `record_billing_overage_item` writes the ID only while the stored ID is null, at `crates/mkc-store-pg/src/billing_subscription.rs:118-121`.
- **Problem:** When someone deletes a backfilled item in Stripe within 24 hours, the next backfill sends the same key, gets the first response again, and saves the deleted item's ID. No new item is created.
- **Impact if no action:** The subscription has no metered item until a later webhook after the key expires, and Stripe does not invoice the overage of that time.
- **Root question:** How does the backfill make sure that the item that it saves still exists?
- **Options:**
  - **A.** Change nothing. Only a manual Stripe edit causes it. Effort: Small.
  - **B.** After a create, read the subscription again, and save the item only when the subscription holds it. Otherwise retry later with a new key. The change goes in `reconcile_overage_item`. Test it beside `seat_worker_backfills_a_live_subscription_and_adopts_after_a_lost_response`, at `crates/mkc-api/tests/billing/overage_subscription_tests.rs:81`. The Stripe double in `crates/mkc-api/tests/billing/stripe_routes.rs` replays a repeated idempotency key in `route` and deletes an item in `delete_item`. Effort: Small.
  - **C.** Use a new key for each attempt. A lost response can then add a second metered item. Effort: Small.
- **Left out:** None. These are the three approaches.
- **Wider fix:** None. No other writer repeats a create key after a deletion.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/overage-accrues-without-a-metered-item.md`: the same stored item ID. Its option B builds the confirmed item with the re-read of B here. Its option A trusts the stored ID, which this item can make wrong.
  - `plans/follow-ups/subscriptions-keep-a-replaced-meter.md`: a shared fix. Its option E gates overage on a subscription read, not on the stored ID, so it also stops the loss of this item.
- **Recommendation:** B. It keeps one item after a lost response and recovers from a deletion.
- **Action:** fix after merge, apply B, because only a rare manual Stripe edit causes it and no workspace bills overage yet.
