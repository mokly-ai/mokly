# mkc-billing

Provider-independent billing policy and workers for Mokly Cloud. The crate sits
between the API (`mkc-api`), which maps its outcomes to HTTP, and the Stripe
adapter (`mkc-billing-stripe`), which it reaches only through the
`mkc-billing-interface` traits. Depend on it for transactional plan gates,
startup price and meter verification, subscription cancellation before
organization deletion, and the webhook, seat and overage workers.

## Responsibilities

Read organization plans inside caller-owned transactions. Verify catalogue
prices and the overage meter. Cancel live subscriptions before organization
deletion. Apply durable webhook deliveries. Reconcile subscription items with
seat counts and verified overage. Send whole-cent reports to Stripe.

## What This Crate Does

`Entitlements` answers plan questions with the caller's own `Queries`, so a plan
gate and the write it protects share one transaction. It also reads agent pools
and trial credit. `mokly_credits_available` says whether an account can make a
model request on Mokly credits. `hold_mokly_credits` holds the whole largest
cost of one model request for its payer under the workspace lock, and on Free
under the lock of the payer's trial credit. A request starts only while the
payer's other holds leave a credit, so in any order of starts, ends and
charges the requests that run at once pass the credits by less than one
request. It answers `Spent` at spent credits and `Busy` when the other holds
leave no credit. A hold records the credits that it takes: the payer's trial
credit, or the Team period with the pool's credits and the overage limit of
that moment. A hold counts for `HOLD_LIFETIME`, two hours, and the same
transaction prunes the holds of the workspace and of the payer that expired a
day before, also those of a deleted workspace.
`largest_request_cost` reads that largest cost from the body of a Claude
message request: the list price of its model for `max_tokens` of output and
for its input at the highest input price, where the body's bytes, without the
whitespace between its JSON values and the inline data of images, bound the
input, and the model's context caps it. An input whose tokens the body does
not bound, such as a PDF or a block type that the reader does not name, makes
the input the whole context. It refuses a body above `LARGEST_BODY_BYTES`,
32 MiB, a body with a top-level field or a message field that the reader does
not name, and a request that starts paid work at the provider, such as a tool
that the provider runs. It counts as it parses and keeps no list, so one read
keeps the nesting depth of the body and one copy of its longest string with
an escape, at most about twice the 32 MiB limit. `charge_model_usage` charges one answer on Mokly
credits and takes an entry ID and occurrence time; a repeated entry ID charges
nothing again. `charge_held_model_usage` charges the answer of a held request
to the credits and the period that its hold took, at the time of the request's
start: the trial credit, or the pool and the overage room of the hold's Team
period, with at least the pool's credits and the overage limit that the hold
counted, also after a return to Free. The counted limit stays also when no
verified overage price exists at the charge; a higher limit of now counts only
while the period is current and such a price exists, and the overage stop of a
workspace delete stops the overage. After a delete of the workspace, a trial
hold's answer spends the trial credit with no ledger entry, and Mokly absorbs
a pool hold's answer with a warning. A sandbox charge takes an interval ID and its inclusive start and
exclusive end. It splits the elapsed time at pool resets. Run each charge, and
`agent_pool`, which saves the current period, inside a serializable
transaction. `read_agent_pool`, `mokly_credits_available` and
`sandbox_time_available` neither lock nor write, so they can run in a read-only
transaction, and their answer can lag a charge that runs at the same time.
The `AgentPool` of a Team workspace gives `team_credit_state`, a
`TeamCreditState` that the exact amounts which charge and refuse requests
decide: `Pool` while any included credit is left, `Overage` when the included
credits are used up and billable overage room is left, and `Spent` when both
are used up. It is `None` on Free, and `credits_spent` is true exactly in
`Spent`.
A charge applies the included
amounts, the trial credit, and any billable overage. Each charge takes the
overage price of the shared overage verification at the time of the charge, else
the price verified at startup. So the overage of `charge_model_usage` and of a
sandbox charge bills past the pool, and their overage room shrinks, while a
verified overage price exists. The same transaction records each whole cent in
the meter outbox.

`PriceVerifier` lists both seat prices in one request. `check_overage` checks
the metered price and its meter separately and classifies a stable mismatch
apart from an unanswered read. `OverageVerification` shares the result with
entitlements, Checkout, seat reconciliation, report delivery and deletion.
`BillingLifecycle` cancels
a live subscription after closing overage. Its `OverageClosing` step decides
whether the cancellation waits: always for an attempt in flight, and for the
one attempt of each due report only while the overage price and meter are
verified, because no report can be sent otherwise. `BillingDeliveryWorker`
claims due webhooks, reconciles subscriptions and schedules retries.
`SeatReconciler` sends durable seat commands, backfills missing Stripe period
dates and keeps each live subscription's metered item on the verified price.
`DatabaseOverageWorker` claims due reports,
sends whole cents with a stable event identifier and a key per attempt, and
stops delivery at the invoice cutoff. The requeue command makes safe stopped
reports due again. `BillingRecovery` requeues failed webhooks.

## Quick Start

```rust
use std::sync::Arc;

use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_billing::overage_price::verify_overage;
use mkc_billing::overage_worker::DatabaseOverageWorker;
use mkc_billing::prices::{PriceVerifier, ProviderPriceVerifier};
use mkc_billing::seats::worker::{DatabaseSeatReconciler, SeatReconciler};
use mkc_billing::worker::worker::{BillingDeliveryWorker, DatabaseBillingDeliveryWorker};
use mkc_billing_interface::provider::BillingProvider;
use mkc_store_interface::store::Store;

/// Compose the plan gate and billing workers at the application boundary.
fn compose(
    store: Arc<dyn Store>,
    runtime: Arc<dyn Runtime>,
    provider: Arc<dyn BillingProvider>,
    single_attempt_provider: Arc<dyn BillingProvider>,
    verification: Arc<dyn BillingProvider>,
) -> (
    Arc<dyn Entitlements>,
    Arc<dyn BillingDeliveryWorker>,
    Option<Arc<dyn SeatReconciler>>,
    Option<Arc<dyn BillingDeliveryWorker>>,
) {
    let prices = ProviderPriceVerifier {
        provider: verification.clone(),
    }.verify();
    let identities = prices.identities();
    let overage = verify_overage(verification.as_ref(), &prices);
    let entitlements = DatabaseEntitlements::new(overage.clone());
    let reports = overage.as_ref().map(|_| {
        Arc::new(DatabaseOverageWorker {
            store: store.clone(),
            runtime: runtime.clone(),
            provider: single_attempt_provider,
            finalization_grace_seconds: 3_600,
        }) as Arc<dyn BillingDeliveryWorker>
    });
    let deliveries = DatabaseBillingDeliveryWorker::new(
        store.clone(),
        runtime.clone(),
        provider.clone(),
        identities.clone(),
    );
    // The seat worker starts only when both catalogue prices verified.
    let seats = identities.map(|prices| {
        Arc::new(
            DatabaseSeatReconciler::new(store, runtime, provider, prices).with_overage(overage),
        ) as Arc<dyn SeatReconciler>
    });
    (Arc::new(entitlements), Arc::new(deliveries), seats, reports)
}
```

Operators inspect and requeue retained deliveries through the API binary:

```sh
mkc-api billing-delivery-status
mkc-api requeue-billing-delivery --event evt_example
mkc-api requeue-overage-reports
```

## Development

```sh
cargo test -p mkc-billing
cargo clippy -p mkc-billing --all-targets -- -D warnings
```

Unit tests drive the workers with unimock stores and providers; the Postgres
queries they call are tested in `mkc-store-pg`.

### Key Code

- [entitlements.rs](./src/entitlements.rs) — `Entitlements` and `DatabaseEntitlements` evaluate plan and usage rules inside the caller's transaction, check the Mokly credits of a model request, hold its largest cost with `hold_mokly_credits`, charge each answer on Mokly credits with `charge_held_model_usage`, or with `charge_model_usage` when no hold names it, and charge the time of a sandbox interval with `charge_sandbox_time`, which callers reach through `dyn Entitlements`. [database_entitlements.rs](./src/database_entitlements.rs) holds `DatabaseEntitlements` and its overage price state.
- [agent_usage](./src/agent_usage/) — Claude list prices, pool periods, and atomic model and sandbox charges. Both charges of [charge.rs](./src/agent_usage/charge.rs) read the shared overage verification state through `DatabaseEntitlements`. [price_table.rs](./src/agent_usage/price_table.rs) holds the prices of each model, and [pricing.rs](./src/agent_usage/pricing.rs) prices one answer.
- [agent_usage/pool.rs](./src/agent_usage/pool.rs) — `AgentPool`, the use, the included amounts, the overage room and the `TeamCreditState` of one workspace period; [period.rs](./src/agent_usage/period.rs) resolves the period from the plan and the subscription, reads its included amounts for the Editor seats of now, and saves the current period when the caller asks.
- [agent_usage/hold.rs](./src/agent_usage/hold.rs) — `CreditHoldRequest`, `CreditHold` and the hold of the largest cost of a request on the payer's credits; [held.rs](./src/agent_usage/held.rs) — the credits that a hold records and the charge of its answer to them; [request_cost.rs](./src/agent_usage/request_cost.rs) — `largest_request_cost` and `UnboundedRequest`, with the counting body reader of [request_body.rs](./src/agent_usage/request_body.rs), its blocks in [request_body_blocks.rs](./src/agent_usage/request_body_blocks.rs), its tools and context edits in [request_body_tools.rs](./src/agent_usage/request_body_tools.rs), and its visitors in [request_body_read.rs](./src/agent_usage/request_body_read.rs). [tests/request_body_memory.rs](./tests/request_body_memory.rs) checks that the read allocates nothing for each message, block or tool.
- [agent_usage/sandbox.rs](./src/agent_usage/sandbox.rs) — `charge_sandbox_time` records all slices of an interval in the caller's transaction.
- [prices.rs](./src/prices.rs) — `PriceVerifier` and `VerifiedPrices` verify the two seat prices at startup.
- [overage_price.rs](./src/overage_price.rs) — `check_overage` verifies the overage price and meter and resolves one subscription line.
- [overage_verification.rs](./src/overage_verification.rs) — `DatabaseOverageVerifier` retries unanswered provider reads and updates the shared state.
- [overage_worker.rs](./src/overage_worker.rs) — `DatabaseOverageWorker` delivers the whole-cent outbox under a lease. `VerifiedOverageWorker` runs it only while the shared overage verification holds a verified price and meter, and implements `OverageClosing`.
- [overage_closing.rs](./src/overage_closing.rs) — `OverageClosing` and `ClosingDelivery`, the closing step of report delivery whose result tells the deletion's cancellation to proceed or to wait.
- [lifecycle.rs](./src/lifecycle.rs) — `BillingLifecycle` and `SubscriptionLifecycle`, the subscription cancellation that precedes organization deletion.
- [worker/worker.rs](./src/worker/worker.rs) — `BillingDeliveryWorker` and `DatabaseBillingDeliveryWorker`, which claim one due delivery under a fenced lease and schedule its retry.
- [worker/plan.rs](./src/worker/plan.rs) — plan derivation from the subscription status and the seat-kind mapping of each subscription item.
- [worker/reconcile.rs](./src/worker/reconcile.rs) — the transaction that writes the subscription, its items, the trial and the plan together with the delivery's completion.
- [seats/worker.rs](./src/seats/worker.rs) — `SeatReconciler` and `DatabaseSeatReconciler`, which reserve one leased command per seat kind before each Stripe write.
- [recovery.rs](./src/recovery.rs) — `BillingRecovery` and `StoreBillingRecovery`, the dead-letter count and requeue behind the operator commands.
- [error.rs](./src/error.rs) — `Error`, the typed outcomes (`NotFound`, `PlanRequired`, `OperationUnavailable`, `ProviderUnavailable`) that `mkc-api` maps to HTTP.

### Related Docs

- [Billing](../../docs/protocol/cloud/billing.md), [Billing plan gates](../../docs/protocol/cloud/billing-plan-gates.md) and [Billing subscriptions](../../docs/protocol/cloud/billing-subscriptions.md)
- [Agent usage](../../docs/protocol/cloud/agent-usage.md) and [Agent credit holds](../../docs/protocol/cloud/agent-credit-holds.md)
- [Billing workers](../../docs/protocol/cloud/billing-workers.md)
- [Stripe billing catalogue](../../docs/protocol/cloud/billing-catalogue.md)
- [Platform model](../../docs/protocol/cloud/platform-model.md)
- [Persistence boundaries](../../docs/protocol/cloud/persistence-boundaries.md)
- [Billing smoke](../../docs/ops/billing-smoke.md) and [Delivery recovery](../../docs/ops/check-recovery.md)
- [Architecture](../../docs/architecture/cloud.md) — the components, their boundaries, and the data flows this crate takes part in.
