//! Invoice cutoff and database-only recovery for stopped meter reports.

use std::process::Command;
use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use diesel::prelude::*;
use mkc_billing::worker::worker::BillingDeliveryWorker;
use mkc_billing_interface::error::{Error, ProviderDetail};
use mkc_billing_interface::meter::ReportMeterEvent;
use mkc_billing_interface::provider::BillingProviderMock;
use mkc_db::schema::agent_overage::agent_overage_reports as reports;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use super::agent_usage_support::{Ledger, time};
use super::overage_delivery_tests::{queue_report, state, worker};

#[test]
fn a_configured_grace_keeps_early_reports_and_stops_reports_that_miss_the_invoice() {
    let Some(db) = Ledger::open() else { return };
    let end = time(5);
    let cutoff = end + Duration::minutes(115);
    let early = queue_report(&db, time(3), end);
    let late = queue_report(&db, time(4), end);
    let provider = Unimock::new(
        BillingProviderMock::report_meter_event
            .next_call(matching!(_))
            .answers_arc(Arc::new(move |_, event: &ReportMeterEvent| {
                assert_eq!(event.identifier, early.to_string());
                Ok(())
            })),
    );
    let (mut worker, clock) = worker(&db, cutoff - Duration::seconds(1), provider);
    worker.finalization_grace_seconds = 7_200;
    assert!(worker.run_once().unwrap());
    assert_eq!(
        state(&db, early).sent_at,
        Some(cutoff - Duration::seconds(1))
    );

    clock.advance(1);
    assert!(worker.run_once().unwrap());
    let stopped = state(&db, late);
    assert_eq!(stopped.last_failure.as_deref(), Some("missed-invoice"));
    assert_eq!(stopped.failed_at, Some(cutoff));
    assert_eq!(stopped.first_unknown_at, None);
}

#[test]
fn recovery_command_requeues_only_safe_reports_without_stripe_configuration() {
    let Some(db) = Ledger::open() else { return };
    let now = DateTime::from_timestamp(Utc::now().timestamp(), 0).unwrap();
    let future = now + Duration::days(1);
    let refused = queue_report(&db, now - Duration::seconds(6), future);
    let provider = Unimock::new(
        BillingProviderMock::report_meter_event
            .next_call(matching!(_))
            .returns(Err(Error::Unauthorized {
                detail: ProviderDetail::none(),
            })),
    );
    let (worker, _) = worker(&db, now, provider);
    assert!(worker.run_once().unwrap());
    let stopped = state(&db, refused);
    assert_eq!(stopped.last_failure.as_deref(), Some("unauthorized"));
    assert_eq!(stopped.first_unknown_at, None);
    assert_eq!(stopped.attempts, 1);

    let ambiguous = queue_report(&db, now - Duration::days(1), future);
    let expired = queue_report(&db, now - Duration::days(3), future);
    let too_old = queue_report(&db, now - Duration::days(36), future);
    let closed = queue_report(&db, now - Duration::days(1), now - Duration::hours(2));
    for (id, unknown) in [
        (ambiguous, Some(now - Duration::hours(2))),
        (expired, Some(now - Duration::hours(25))),
        (too_old, None),
        (closed, None),
    ] {
        diesel::update(reports::table.find(id))
            .set((
                reports::failed_at.eq(now),
                reports::last_failure.eq("unavailable"),
                reports::first_unknown_at.eq(unknown),
            ))
            .execute(&mut db.connection())
            .unwrap();
    }

    let output = Command::new(env!("CARGO_BIN_EXE_mkc-api"))
        .arg("requeue-overage-reports")
        .env_clear()
        .env("MKC_DATABASE_URL", db.database_url())
        .output()
        .unwrap();
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let log: Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(log["fields"]["requeued"], 2);
    assert_eq!(state(&db, refused).failed_at, None);
    assert_eq!(state(&db, refused).attempts, 1);
    assert_eq!(state(&db, ambiguous).failed_at, None);
    assert_eq!(
        state(&db, ambiguous).first_unknown_at,
        Some(now - Duration::hours(2))
    );
    for id in [expired, too_old, closed] {
        assert_eq!(state(&db, id).failed_at, Some(now));
    }
}
