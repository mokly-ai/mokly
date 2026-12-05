# Reports queued before a meter replacement can go to the wrong meter

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the Milestone 19 review of historical metered items.
- **Location:** `crates/mkc-billing/src/agent_usage/charge.rs`, `crates/mkc-billing/src/seats/overage_item.rs`, and `crates/mkc-billing/src/overage_worker.rs`.
- **Reason:** Changing the routing or settlement of a queued charge affects which invoice pays for its usage.
- **Category:** Product bug.

- **Terms:** A historical meter is the Stripe meter owned by a subscription's previous metered price.
- **Background:** Checkout selects flexible billing. The seat worker moves an incompatible flexible item to the verified price and waits for renewal before it moves a classic item. New overage is available after a Stripe read confirms the item on the verified price and meter.
- **Problem:** Earlier overage reports store the period and cents. They have no record of the meter that billed that period. The worker uses the current catalogue meter when it sends them.
- **Impact if no action:** Stripe can accept a queued event on the current meter even though the workspace's old invoice reads the historical meter.
- **Root question:** How should a meter replacement settle reports that the workspace queued before the switch?
- **Options:**
  - **A.** Stop those reports and record their cents as absorbed when a replacement leaves them without an invoice. Effort: Medium.
  - **B.** Bind reports to their billing meter and drain eligible historical reports before changing the metered item. Keep both provider meter identities until the old period settles. Effort: Large.
- **Wider fix:** B gives each charge a durable route to its original billing meter.
- **Previous examples:** `plans/follow-ups/overage-backfill-saves-deleted-item.md` tracks recovery when Stripe replays a successful create for an item that it no longer holds.
- **Related:**
  - `plans/follow-ups/late-overage-reports-miss-the-invoice.md` tracks comparing acknowledgements with the finalized invoice.
  - `plans/follow-ups/stripe-checks-miss-charge-settings.md` tracks broader meter and price compatibility.
- **Recommendation:** B. It keeps an eligible report on the meter that its invoice uses.
- **Action:** Ask the user before adding historical meter routing or absorbing these charges.
