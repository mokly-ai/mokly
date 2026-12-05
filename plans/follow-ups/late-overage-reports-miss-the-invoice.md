# Compare accepted overage reports with finalized invoices

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the Milestone 19 review of late Stripe meter events.
- **Location:** `crates/mkc-billing/src/overage_worker.rs`, `docs/protocol/cloud/billing-workers.md`, and `docs/protocol/cloud/agent-usage.md`.
- **Reason:** An invoice adjustment adds a billing path and needs explicit rules against double charging.
- **Category:** Product bug.

- **Terms:** An accepted event is a Stripe acknowledgement of the meter request. A finalized invoice fixes the amount Stripe bills.
- **Background:** The worker stops each report at the period end plus the configured finalization grace, less five minutes. It stores a `missed-invoice` failure and the recovery command leaves that report stopped. A request sent before the cutoff can still be processed asynchronously or encounter an invoice that closed earlier.
- **Problem:** A successful request marks the report sent. Mokly does not compare the accepted cents with the finalized overage line.
- **Impact if no action:** An accepted event can appear delivered while no invoice includes it. The operator has to compare the amounts by hand.
- **Root question:** How should Mokly detect and resolve accepted cents that an invoice did not bill?
- **Options:**
  - **A.** Compare the report totals with the finalized invoice and record the difference for operator review. Effort: Medium.
  - **C.** Compare the totals and create one adjustment for a confirmed undercharge. Give the adjustment a stable identity so retries cannot collect it twice. The API's restricted Stripe key currently has Invoices Read access. Effort: Large.
- **Wider fix:** C can also reconcile an early invoice close, a historical meter loss, or a Stripe processing error.
- **Previous examples:** Stripe describes events accepted after invoice finalization in its [meter event timestamp guide](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api#event-timestamps).
- **Related:**
  - `plans/follow-ups/subscriptions-keep-a-replaced-meter.md` tracks queued reports that can reach a different billing meter.
  - `plans/follow-ups/meter-error-reports-are-not-read.md` tracks errors Stripe reports after an acknowledgement.
  - `plans/follow-ups/workspace-deletion-drops-unbilled-overage.md` tracks earlier draft and open invoices at cancellation.
- **Recommendation:** A. It gives operators a confirmed discrepancy without issuing an automatic charge.
- **Action:** Ask the user how the product should settle a confirmed discrepancy.
