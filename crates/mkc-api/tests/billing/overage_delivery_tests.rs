//! Due reports and lease recovery against the migrated Postgres outbox.

use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use chrono::{DateTime, Duration, Utc};
use diesel::prelude::*;
use mkc_auth::runtime::Runtime;
use mkc_billing::entitlements::Entitlements;
use mkc_billing::overage_worker::DatabaseOverageWorker;
use mkc_billing::worker::worker::BillingDeliveryWorker;
use mkc_billing_interface::error::{Error, ProviderDetail};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProviderMock;
use mkc_config::billing::DEFAULT_FINALIZATION_GRACE_SECONDS;
use mkc_db::schema::agent_overage::agent_overage_reports as reports;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_overage_delivery::OverageDeliveryOutcome;
use mkc_store_interface::billing_customer::BillingCustomer;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy};
use super::test_runtime::TestRuntime;

#[test]
fn a_due_report_retries_at_the_provider_deadline_with_the_same_event() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let id = queue_report(&db, at, at + Duration::days(1));
    let identifier = id.to_string();
    let attempts = AtomicUsize::new(0);
    let provider = Unimock::new(
        BillingProviderMock::report_meter_event
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, event: &ReportMeterEvent| {
                assert_eq!(event.event_name, "mokly_agent_overage");
                assert_eq!(
                    event.customer_id,
                    format!("cus_overage_report_{identifier}")
                );
                assert_eq!(event.cents, 7);
                assert_eq!(event.identifier, identifier);
                assert_eq!(event.timestamp, at.timestamp());
                let attempt = attempts.fetch_add(1, Ordering::SeqCst) + 1;
                assert_eq!(event.idempotency_key, format!("{identifier}:{attempt}"));
                if attempt == 1 {
                    Err(Error::RateLimited {
                        retry_after: 19,
                        detail: ProviderDetail::none(),
                    })
                } else {
                    Ok(())
                }
            }))
            .n_times(2),
    );
    let (worker, clock) = worker(&db, at - Duration::seconds(1), provider);
    assert!(!worker.run_once().unwrap());
    clock.advance(1);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        state(&db, id),
        State {
            attempts: 1,
            due_at: at + Duration::seconds(19),
            sent_at: None,
            failed_at: None,
            last_failure: Some("rate-limited".into()),
            first_unknown_at: None,
        }
    );
    clock.advance(18);
    assert!(!worker.run_once().unwrap());
    clock.advance(1);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        state(&db, id),
        State {
            attempts: 2,
            due_at: clock.now(),
            sent_at: Some(clock.now()),
            failed_at: None,
            last_failure: None,
            first_unknown_at: None,
        }
    );
    assert!(!worker.run_once().unwrap());
}

#[test]
fn repeated_outages_cap_backoff_and_stop_at_the_unknown_outcome_deadline() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let id = queue_report(&db, at, at + Duration::days(1));
    let attempts = AtomicUsize::new(0);
    let provider = Unimock::new(
        BillingProviderMock::report_meter_event
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                if attempts.fetch_add(1, Ordering::SeqCst) == 0 {
                    Err(Error::RateLimited {
                        retry_after: 19,
                        detail: ProviderDetail::none(),
                    })
                } else {
                    Err(Error::Unavailable)
                }
            }))
            .n_times(13),
    );
    let (worker, clock) = worker(&db, at, provider);
    for delay in [0, 19, 10, 20, 40, 80, 160, 320, 640, 1_280, 1_800, 1_800] {
        clock.advance(delay);
        assert!(worker.run_once().unwrap());
    }
    assert_eq!(state(&db, id).due_at, clock.now() + Duration::minutes(30));
    let first_day = at + Duration::hours(24);
    clock.advance((first_day - clock.now()).num_seconds());
    assert!(worker.run_once().unwrap());
    let deadline = first_day + Duration::seconds(19);
    assert_eq!(state(&db, id).due_at, deadline);
    clock.advance(19);
    assert!(worker.run_once().unwrap());
    assert_eq!(
        state(&db, id),
        State {
            attempts: 14,
            due_at: deadline,
            sent_at: None,
            failed_at: Some(deadline),
            last_failure: Some("expired-identifier".into()),
            first_unknown_at: Some(at + Duration::seconds(19)),
        }
    );
    clock.advance(600);
    assert!(!worker.run_once().unwrap());
}

#[test]
fn expired_occurrences_and_identifiers_remain_failed_without_a_provider_call() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let expired_occurrence = queue_report(&db, at, at + Duration::days(37));
    let now = at + Duration::days(36);
    let (worker, clock) = worker(&db, now, Unimock::new(()));
    assert!(worker.run_once().unwrap());
    let stale = state(&db, expired_occurrence);
    assert_eq!(stale.failed_at, Some(now));
    assert_eq!(stale.last_failure.as_deref(), Some("expired-timestamp"));

    let expired_identifier = queue_report(&db, now, now + Duration::days(1));
    db.transaction(|queries| {
        let report = queries
            .claim_agent_overage(now, Uuid::now_v7(), now + Duration::minutes(5), None)
            .unwrap()
            .unwrap();
        assert_eq!(report.id, expired_identifier);
    });
    clock.advance(24 * 60 * 60);
    assert!(worker.run_once().unwrap());
    let stale = state(&db, expired_identifier);
    assert_eq!(stale.failed_at, Some(clock.now()));
    assert_eq!(stale.last_failure.as_deref(), Some("expired-identifier"));
    assert!(!worker.run_once().unwrap());
}

#[test]
fn a_new_claim_fences_an_earlier_lease() {
    let Some(db) = Ledger::open() else { return };
    let at = time(4);
    let id = queue_report(&db, at, at + Duration::days(1));
    let original = Uuid::now_v7();
    let successor = Uuid::now_v7();
    let expiry = at + Duration::minutes(5);
    db.transaction(|queries| {
        let result = queries
            .claim_agent_overage(at, original, expiry, None)
            .unwrap()
            .unwrap();
        assert_eq!(result.id, id);
    });
    db.transaction(|queries| {
        assert!(
            queries
                .claim_agent_overage(at, successor, expiry, None)
                .unwrap()
                .is_none()
        );
    });
    db.transaction(|queries| {
        let result = queries
            .claim_agent_overage(expiry, successor, expiry + Duration::minutes(5), None)
            .unwrap()
            .unwrap();
        assert_eq!(result.id, id);
        assert_eq!(result.first_unknown_at, Some(at));
        assert_eq!(result.attempt_started_at, expiry);
        assert_eq!(result.previous_attempts, 1);
    });
    db.transaction(|queries| {
        assert!(
            !queries
                .finish_agent_overage(id, original, false, &OverageDeliveryOutcome::Sent(expiry))
                .unwrap()
        );
        assert!(
            queries
                .finish_agent_overage(id, successor, false, &OverageDeliveryOutcome::Sent(expiry))
                .unwrap()
        );
    });
    assert_eq!(state(&db, id).sent_at, Some(expiry));
}

pub(super) fn queue_report(db: &Ledger, at: DateTime<Utc>, end: DateTime<Utc>) -> Uuid {
    let (workspace, owner) = db.workspace(Plan::Team);
    db.subscription(workspace, at - Duration::days(1), end, false);
    db.limit(workspace, 1);
    let id = Uuid::now_v7();
    db.transaction(|queries| {
        queries
            .save_billing_customer(&BillingCustomer {
                organization_id: workspace,
                provider_customer_id: format!("cus_overage_report_{id}"),
                trial_used_at: None,
                created_at: at,
                version: 1,
            })
            .unwrap();
        verified_policy()
            .charge_model_usage(queries, id, workspace, owner, &model(807), at)
            .unwrap();
    });
    id
}

pub(super) fn worker(
    db: &Ledger,
    at: DateTime<Utc>,
    provider: Unimock,
) -> (DatabaseOverageWorker, Arc<TestRuntime>) {
    let clock = Arc::new(TestRuntime::new(at));
    (
        DatabaseOverageWorker {
            store: db.store.clone(),
            runtime: clock.clone(),
            provider: Arc::new(provider),
            finalization_grace_seconds: DEFAULT_FINALIZATION_GRACE_SECONDS,
        },
        clock,
    )
}

#[derive(Debug, PartialEq, Eq, Queryable)]
pub(super) struct State {
    pub(super) attempts: i32,
    pub(super) due_at: DateTime<Utc>,
    pub(super) sent_at: Option<DateTime<Utc>>,
    pub(super) failed_at: Option<DateTime<Utc>>,
    pub(super) last_failure: Option<String>,
    pub(super) first_unknown_at: Option<DateTime<Utc>>,
}

pub(super) fn state(db: &Ledger, id: Uuid) -> State {
    reports::table
        .find(id)
        .select((
            reports::attempts,
            reports::due_at,
            reports::sent_at,
            reports::failed_at,
            reports::last_failure,
            reports::first_unknown_at,
        ))
        .first(&mut db.connection())
        .unwrap()
}
