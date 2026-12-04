//! Recover Stripe pool windows around stale and incomplete subscription dates.

use std::sync::Arc;

use chrono::Months;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_billing::prices::VerifiedPriceIds;
use mkc_billing::seats::worker::{DatabaseSeatReconciler, SeatReconciler};
use mkc_billing_interface::provider::BillingProviderMock;
use mkc_domain::values::{Plan, Role, SeatKind};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mkc_store_interface::billing_subscription::BillingSubscriptionItem;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time};
use super::stripe_double::{COLLABORATOR_PRICE, EDITOR_PRICE};
use super::stripe_fixtures;
use super::test_runtime::TestRuntime;

#[test]
fn a_charge_after_renewal_uses_the_new_pool_and_keeps_its_report_on_confirmation() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::new(true);
    let (workspace, payer) = db.workspace(Plan::Team);
    let reset = time(15);
    db.subscription(workspace, time(2), reset, false);
    db.limit(workspace, 1);
    db.transaction(|queries| {
        policy
            .charge_model_usage(
                queries,
                Uuid::now_v7(),
                workspace,
                payer,
                &model(800),
                time(3),
            )
            .unwrap();
    });
    let id = Uuid::now_v7();
    let charge = || {
        db.transaction(|queries| {
            policy
                .charge_model_usage(queries, id, workspace, payer, &model(805), time(16))
                .unwrap()
        })
    };
    let provisional = charge();
    assert_eq!(provisional.pool.period_start, reset);
    assert_eq!(provisional.pool.resets_at, reset + Months::new(1));
    assert_eq!(
        provisional.split,
        AgentChargeSplit {
            pool_nanocents: 800_000_000_000,
            overage_nanocents: 5_000_000_000,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(db.reports(), vec![(id, 5, reset, time(16))]);

    db.subscription(workspace, reset, time(29), false);
    let confirmed = db.transaction(|queries| {
        queries
            .agent_pool_period(workspace, reset)
            .unwrap()
            .unwrap()
    });
    assert_eq!(confirmed.end, time(29));
    assert_eq!(confirmed.reported_cents, 5);
    let replay = charge();
    assert_eq!(replay.pool.resets_at, time(29));
    assert_eq!(replay.pool.credits_used_cents, Some(800));
    assert_eq!(replay.split, provisional.split);
    assert_eq!(db.reports(), vec![(id, 5, reset, time(16))]);
}

#[test]
fn a_late_charge_uses_the_saved_stripe_period_before_the_current_start() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::new(true);
    let (workspace, payer) = db.workspace(Plan::Team);
    db.subscription(workspace, time(2), time(15), false);
    db.limit(workspace, 1);
    db.transaction(|queries| {
        policy
            .charge_model_usage(
                queries,
                Uuid::now_v7(),
                workspace,
                payer,
                &model(799),
                time(3),
            )
            .unwrap();
    });
    db.subscription(workspace, time(15), time(29), false);
    db.member(workspace, db.user(), Role::Member);
    let id = Uuid::now_v7();
    let late = db.transaction(|queries| {
        policy
            .charge_model_usage(queries, id, workspace, payer, &model(2), time(10))
            .unwrap()
    });
    assert_eq!(late.pool.period_start, time(2));
    assert_eq!(late.pool.resets_at, time(15));
    assert_eq!(
        late.split,
        AgentChargeSplit {
            pool_nanocents: 1_000_000_000,
            overage_nanocents: 1_000_000_000,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(db.reports(), vec![(id, 1, time(2), time(10))]);
}

#[test]
fn seat_reconciliation_backfills_the_missing_start_of_a_live_subscription() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::new(true);
    let (workspace, _) = db.workspace(Plan::Team);
    let end = time(29);
    let at = time(4);
    db.subscription(workspace, time(2), end, false);
    let subscription_id = db.transaction(|queries| {
        let mut binding = queries.billing_subscription(workspace).unwrap().unwrap();
        binding.current_period_start = None;
        queries.save_billing_subscription(&binding).unwrap();
        queries
            .save_billing_subscription_item(&BillingSubscriptionItem {
                id: Uuid::now_v7(),
                organization_id: workspace,
                seat_kind: SeatKind::Editor,
                provider_item_id: "si_editor_fixture".into(),
                price_id: EDITOR_PRICE.into(),
                quantity: 1,
            })
            .unwrap();
        binding.provider_subscription_id
    });
    let before = db.transaction(|queries| policy.agent_pool(queries, workspace, at).unwrap());
    assert_eq!(before.resets_at, end);
    assert!(
        db.transaction(|queries| queries
            .agent_pool_period(workspace, before.period_start)
            .unwrap())
            .is_none()
    );

    let mut response = stripe_fixtures::body("subscription");
    response["id"] = json!(subscription_id);
    for item in response["items"]["data"].as_array_mut().unwrap() {
        item["current_period_start"] = json!(time(2).timestamp());
        item["current_period_end"] = json!(end.timestamp());
    }
    let provider = Unimock::new(
        BillingProviderMock::retrieve_subscription
            .next_call(matching!(_))
            .returns(Ok(serde_json::from_value(response).unwrap())),
    );
    let worker = DatabaseSeatReconciler::new(
        db.store.clone(),
        Arc::new(TestRuntime::new(at)),
        Arc::new(provider),
        VerifiedPriceIds {
            editor: EDITOR_PRICE.into(),
            collaborator: COLLABORATOR_PRICE.into(),
        },
    );
    assert!(worker.run_once().unwrap());
    db.transaction(|queries| {
        let binding = queries.billing_subscription(workspace).unwrap().unwrap();
        assert_eq!(binding.current_period_start, Some(time(2)));
        assert_eq!(binding.current_period_end, Some(end));
        assert_eq!(binding.provider_subscription_id, subscription_id);
        let pool = policy.agent_pool(queries, workspace, at).unwrap();
        assert_eq!(pool.period_start, time(2));
        assert_eq!(pool.resets_at, end);
        assert_eq!(pool.credits_left_cents, Some(800));
    });
}
