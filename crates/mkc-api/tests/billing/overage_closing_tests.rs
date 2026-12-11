//! Workspace cancellation fences charges and drains its own due reports.

use std::sync::Arc;

use chrono::Duration;
use mkc_billing::entitlements::Entitlements;
use mkc_billing::error::Error as BillingError;
use mkc_billing::lifecycle::{BillingLifecycle, SubscriptionLifecycle};
use mkc_billing::overage_closing::{ClosingDelivery, OverageClosing};
use mkc_billing::overage_price::{OverageVerification, OverageVerificationOutcome};
use mkc_billing::overage_worker::{DatabaseOverageWorker, VerifiedOverageWorker};
use mkc_billing_interface::error::{Error, ProviderDetail};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProviderMock;
use mkc_config::billing::DEFAULT_FINALIZATION_GRACE_SECONDS;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_overage_delivery::OverageDeliveryOutcome;
use mkc_store_interface::agent_usage::AgentOverageReport;
use mkc_store_interface::billing_customer::BillingCustomer;
use mkc_store_interface::billing_state::BillingFailure;
use mkc_store_interface::store::Callback;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy, verified_price};
use super::overage_delivery_tests::{queue_report, state};
use super::test_runtime::TestRuntime;

#[test]
fn cancellation_waits_for_pending_attempts_and_drains_only_the_closed_workspace() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let (organization, owner) = db.workspace(Plan::Team);
    db.subscription(organization, time(1), time(29), false);
    db.limit(organization, 1);
    let due = Uuid::now_v7();
    let future = Uuid::now_v7();
    db.transaction(|queries| {
        queries
            .save_billing_customer(&BillingCustomer {
                organization_id: organization,
                provider_customer_id: "cus_closing".into(),
                trial_used_at: None,
                created_at: at,
                version: 1,
            })
            .unwrap();
        verified_policy()
            .charge_model_usage(queries, due, organization, owner, &model(807), at)
            .unwrap();
        queries
            .insert_agent_overage_report(&AgentOverageReport {
                id: future,
                organization,
                period_start: time(1),
                cents: 3,
                occurred_at: at + Duration::seconds(20),
            })
            .unwrap();
    });
    let lease = Uuid::now_v7();
    db.transaction(|queries| {
        let claim = queries
            .claim_agent_overage(at, lease, at + Duration::minutes(5), None)
            .unwrap()
            .unwrap();
        assert_eq!(claim.id, due);
    });
    let other = queue_report(&db, at - Duration::minutes(1), time(29));

    let store = db.store.clone();
    let subscription_id = format!("sub_{organization}");
    let provider = Arc::new(Unimock::new((
        BillingProviderMock::report_meter_event
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, event: &ReportMeterEvent| {
                assert_eq!(event.idempotency_key, format!("{due}:2"));
                Ok(())
            })),
        BillingProviderMock::cancel_subscription
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, id| {
                assert_eq!(id, subscription_id);
                store
                    .transaction(&mut Callback(&mut |queries| {
                        let charge = verified_policy()
                            .charge_model_usage(
                                queries,
                                Uuid::now_v7(),
                                organization,
                                owner,
                                &model(1),
                                at,
                            )
                            .unwrap();
                        assert_eq!(charge.split.absorbed_nanocents, 1_000_000_000);
                        Ok(())
                    }))
                    .unwrap();
                Err(Error::NotFound {
                    detail: ProviderDetail::none(),
                })
            })),
    )));
    let clock = Arc::new(TestRuntime::new(at));
    let closing = Arc::new(VerifiedOverageWorker::new(
        Arc::new(DatabaseOverageWorker {
            store: db.store.clone(),
            runtime: clock.clone(),
            provider: provider.clone(),
            finalization_grace_seconds: DEFAULT_FINALIZATION_GRACE_SECONDS,
        }),
        OverageVerification::from_option(Some(verified_price())),
    ));
    let lifecycle = SubscriptionLifecycle {
        store: db.store.clone(),
        runtime: clock,
        provider: Some(provider),
        overage: Some(closing.clone()),
    };
    assert!(matches!(
        lifecycle.cancel_for_deletion(organization),
        Err(BillingError::ProviderUnavailable { .. })
    ));
    db.transaction(|queries| {
        assert!(
            queries
                .finish_agent_overage(
                    due,
                    lease,
                    false,
                    &OverageDeliveryOutcome::Retry(at, BillingFailure::RateLimited)
                )
                .unwrap()
        );
    });
    db.transaction(|queries| {
        queries.lock_agent_billing(organization).unwrap().unwrap();
        assert_eq!(
            closing.close_workspace(organization).unwrap(),
            ClosingDelivery::Pending
        );
    });
    assert_eq!(
        lifecycle
            .cancel_for_deletion(organization)
            .unwrap()
            .provider_subscription_id,
        Some(format!("sub_{organization}"))
    );
    assert_eq!(state(&db, due).sent_at, Some(at));
    assert_eq!(state(&db, future).attempts, 0);
    assert_eq!(state(&db, other).attempts, 0);
}

#[test]
fn unverified_meter_waits_for_the_active_attempt_then_cancels_without_sending() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let (organization, owner) = db.workspace(Plan::Team);
    db.subscription(organization, time(1), time(29), false);
    db.limit(organization, 1);
    let due = Uuid::now_v7();
    db.transaction(|queries| {
        queries
            .save_billing_customer(&BillingCustomer {
                organization_id: organization,
                provider_customer_id: "cus_unverified_closing".into(),
                trial_used_at: None,
                created_at: at,
                version: 1,
            })
            .unwrap();
        verified_policy()
            .charge_model_usage(queries, due, organization, owner, &model(807), at)
            .unwrap();
    });
    let lease = Uuid::now_v7();
    db.transaction(|queries| {
        let claim = queries
            .claim_agent_overage(at, lease, at + Duration::minutes(5), None)
            .unwrap()
            .unwrap();
        assert_eq!(claim.id, due);
    });

    let provider = Arc::new(Unimock::new(
        BillingProviderMock::cancel_subscription
            .some_call(matching!(_))
            .returns(Err(Error::NotFound {
                detail: ProviderDetail::none(),
            })),
    ));
    let clock = Arc::new(TestRuntime::new(at));
    let worker = DatabaseOverageWorker {
        store: db.store.clone(),
        runtime: clock.clone(),
        provider: provider.clone(),
        finalization_grace_seconds: DEFAULT_FINALIZATION_GRACE_SECONDS,
    };
    let lifecycle = SubscriptionLifecycle {
        store: db.store.clone(),
        runtime: clock,
        provider: Some(provider),
        overage: Some(Arc::new(VerifiedOverageWorker::new(
            Arc::new(worker),
            OverageVerification::new(OverageVerificationOutcome::FieldMismatch("meter")),
        ))),
    };
    assert!(matches!(
        lifecycle.cancel_for_deletion(organization),
        Err(BillingError::ProviderUnavailable { .. })
    ));
    db.transaction(|queries| {
        assert!(
            queries
                .finish_agent_overage(
                    due,
                    lease,
                    false,
                    &OverageDeliveryOutcome::Retry(at, BillingFailure::RateLimited)
                )
                .unwrap()
        );
    });
    assert_eq!(
        lifecycle
            .cancel_for_deletion(organization)
            .unwrap()
            .provider_subscription_id,
        Some(format!("sub_{organization}"))
    );
    let report = state(&db, due);
    assert_eq!(
        (report.attempts, report.sent_at, report.failed_at),
        (1, None, None)
    );
}
