//! A run counts the UTC day that ended before it and stores that day's row.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

use std::sync::{Arc, Mutex};

use chrono::{DateTime, NaiveDate, Utc};
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::operator_counts::{
    BuildResults, DailyCounts, OperatorCountsMock, OperatorTotals, PlanCounts,
};
use mkc_store_interface::organization::SeatCounts;
use mkc_store_interface::store::{StoreMock, Transaction};
use unimock::{MockFn, Unimock, matching};

use crate::maintenance::daily_counts::{DailyCount, DailyCounter};

/// One run: the clock, the day it counts, the day's bounds and the activity windows.
struct Case {
    now: &'static str,
    day: &'static str,
    start: &'static str,
    end: &'static str,
    since_30: &'static str,
    since_90: &'static str,
}

const CASES: [Case; 3] = [
    Case {
        now: "2026-12-10T00:00:00Z",
        day: "2026-12-09",
        start: "2026-12-09T00:00:00Z",
        end: "2026-12-10T00:00:00Z",
        since_30: "2026-11-10",
        since_90: "2026-09-11",
    },
    Case {
        now: "2026-12-10T23:59:59.999999Z",
        day: "2026-12-09",
        start: "2026-12-09T00:00:00Z",
        end: "2026-12-10T00:00:00Z",
        since_30: "2026-11-10",
        since_90: "2026-09-11",
    },
    Case {
        now: "2026-12-09T23:59:59.999999Z",
        day: "2026-12-08",
        start: "2026-12-08T00:00:00Z",
        end: "2026-12-09T00:00:00Z",
        since_30: "2026-11-09",
        since_90: "2026-09-10",
    },
];

fn at(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

fn day(value: &str) -> NaiveDate {
    value.parse().unwrap()
}

/// The count queries, which record each call and answer fixed counts: 7 accounts active
/// since `since_30` and 10 since any other day.
fn queries(calls: Arc<Mutex<Vec<String>>>, since_30: NaiveDate) -> Unimock {
    let (totals, sign_ups, builds, active) = (calls.clone(), calls.clone(), calls.clone(), calls);
    Unimock::new((
        OperatorCountsMock::operator_totals
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, until: DateTime<Utc>| {
                totals.lock().unwrap().push(format!("totals {until:?}"));
                Ok(OperatorTotals {
                    users: 11,
                    workspaces: PlanCounts { free: 5, team: 2 },
                    projects: 9,
                    publications: 40,
                    stored_bytes: 1_234,
                    subscriptions: 2,
                    seats: SeatCounts {
                        editors: 6,
                        collaborators: 3,
                    },
                })
            })),
        OperatorCountsMock::operator_sign_ups
            .each_call(matching!(_))
            .answers_arc(Arc::new(
                move |_, from: DateTime<Utc>, until: DateTime<Utc>| {
                    sign_ups
                        .lock()
                        .unwrap()
                        .push(format!("sign-ups {from:?} {until:?}"));
                    Ok(4)
                },
            )),
        OperatorCountsMock::operator_build_results
            .each_call(matching!(_))
            .answers_arc(Arc::new(
                move |_, from: DateTime<Utc>, until: DateTime<Utc>| {
                    builds
                        .lock()
                        .unwrap()
                        .push(format!("builds {from:?} {until:?}"));
                    Ok(BuildResults {
                        published: 3,
                        failed: 2,
                        timed_out: 1,
                        cancelled: 1,
                        superseded: 1,
                    })
                },
            )),
        OperatorCountsMock::operator_active_accounts
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, since: NaiveDate| {
                active.lock().unwrap().push(format!("active {since}"));
                Ok(if since == since_30 { 7 } else { 10 })
            })),
    ))
}

#[test]
fn a_run_stores_the_counts_of_the_utc_day_that_ended_before_it() {
    for case in CASES {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let saved = Arc::new(Mutex::new(Vec::new()));
        let reads = queries(calls.clone(), day(case.since_30));
        let rows = saved.clone();
        let writes = Unimock::new(
            OperatorCountsMock::save_operator_daily_counts
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, row: &DailyCounts| {
                    rows.lock().unwrap().push(*row);
                    Ok(())
                })),
        );
        let store = Unimock::new((
            StoreMock::read
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                    work.run(&mut reads.clone()).map(|_| ())
                })),
            StoreMock::transaction
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, work: &mut dyn Transaction| {
                    work.run(&mut writes.clone()).map(|_| ())
                })),
        ));
        let counter = DailyCount {
            store: Arc::new(store),
            runtime: Arc::new(Unimock::new(
                RuntimeMock::now
                    .next_call(matching!())
                    .returns(at(case.now)),
            )),
        };
        let expected = DailyCounts {
            day: day(case.day),
            users: 11,
            sign_ups: 4,
            builds: 8,
            active_30_days: 7,
            active_90_days: 10,
            workspaces: PlanCounts { free: 5, team: 2 },
            projects: 9,
            publications: 40,
            stored_bytes: 1_234,
            subscriptions: 2,
            seats: SeatCounts {
                editors: 6,
                collaborators: 3,
            },
            counted_at: at(case.now),
        };
        assert_eq!(counter.record().unwrap(), expected, "{}", case.now);
        assert_eq!(*saved.lock().unwrap(), [expected], "{}", case.now);
        let (start, end) = (at(case.start), at(case.end));
        let mut recorded = calls.lock().unwrap().clone();
        recorded.sort();
        let mut wanted = vec![
            format!("active {}", case.since_30),
            format!("active {}", case.since_90),
            format!("builds {start:?} {end:?}"),
            format!("sign-ups {start:?} {end:?}"),
            format!("totals {end:?}"),
        ];
        wanted.sort();
        assert_eq!(recorded, wanted, "{}", case.now);
    }
}
