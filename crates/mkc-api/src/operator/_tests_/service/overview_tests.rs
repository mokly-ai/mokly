//! The overview: totals counted at the read, windows that end at it, and the history.

#![allow(clippy::unwrap_used)]

use chrono::{DateTime, NaiveDate, Utc};
use mkc_store_interface::operator_counts::{
    BuildResults, DailyCounts, OperatorCountsMock, OperatorTotals, PlanCounts,
};
use mkc_store_interface::organization::SeatCounts;
use serde_json::{json, to_value};
use unimock::{MockFn, Unimock, matching};

use crate::operator::service::OperatorApi;

use super::support::{clocked, now};

fn at(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

fn day(value: &str) -> NaiveDate {
    value.parse().unwrap()
}

/// A stored day whose counts start at `base`.
fn stored(on: &str, base: i64) -> DailyCounts {
    DailyCounts {
        day: day(on),
        users: base,
        sign_ups: base + 1,
        builds: base + 2,
        active_30_days: base + 3,
        active_90_days: base + 4,
        workspaces: PlanCounts {
            free: base + 5,
            team: base + 6,
        },
        projects: base + 7,
        publications: base + 8,
        stored_bytes: base + 9,
        subscriptions: base + 10,
        seats: SeatCounts {
            editors: base + 11,
            collaborators: base + 12,
        },
        counted_at: at("2026-12-10T00:07:00Z"),
    }
}

#[test]
fn the_overview_counts_at_the_read_and_returns_the_newest_stored_days() {
    let queries = Unimock::new((
        OperatorCountsMock::operator_totals
            .some_call(matching!((until) if *until == now()))
            .returns(Ok(OperatorTotals {
                users: 1_284,
                workspaces: PlanCounts {
                    free: 402,
                    team: 58,
                },
                projects: 731,
                publications: 18_204,
                stored_bytes: 412_600_000_000,
                subscriptions: 58,
                seats: SeatCounts {
                    editors: 214,
                    collaborators: 97,
                },
            })),
        OperatorCountsMock::operator_sign_ups
            .some_call(matching!((from, until)
                if *from == at("2026-12-03T12:00:00Z") && *until == now()))
            .returns(Ok(37)),
        OperatorCountsMock::operator_sign_ups
            .some_call(matching!((from, until)
                if *from == at("2026-11-10T12:00:00Z") && *until == now()))
            .returns(Ok(142)),
        OperatorCountsMock::operator_active_accounts
            .some_call(matching!((since) if *since == day("2026-11-10")))
            .returns(Ok(611)),
        OperatorCountsMock::operator_active_accounts
            .some_call(matching!((since) if *since == day("2026-09-11")))
            .returns(Ok(903)),
        OperatorCountsMock::operator_build_results
            .some_call(matching!((from, until)
                if *from == at("2026-11-10T12:00:00Z") && *until == now()))
            .returns(Ok(BuildResults {
                published: 3_912,
                failed: 287,
                timed_out: 14,
                cancelled: 96,
                superseded: 641,
            })),
        OperatorCountsMock::operator_daily_counts
            .some_call(matching!(90))
            .returns(Ok(vec![stored("2026-12-09", 100), stored("2026-12-07", 1)])),
    ));
    assert_eq!(
        to_value(clocked(queries).overview().unwrap()).unwrap(),
        json!({
            "people": {
                "users": 1284,
                "signUps7Days": 37,
                "signUps30Days": 142,
                "active30Days": 611,
                "active90Days": 903,
            },
            "workspaces": {
                "plans": [
                    {"plan": "free", "workspaces": 402},
                    {"plan": "team", "workspaces": 58},
                ],
                "projects": 731,
                "publications": 18204,
            },
            "builds": {
                "published": 3912,
                "failed": 287,
                "timedOut": 14,
                "cancelled": 96,
                "superseded": 641,
            },
            "billing": {
                "subscriptions": 58,
                "editorSeats": 214,
                "collaboratorSeats": 97,
                "storedBytes": 412_600_000_000_i64,
            },
            "history": [
                {
                    "day": "2026-12-09",
                    "users": 100,
                    "signUps": 101,
                    "builds": 102,
                    "active30Days": 103,
                    "workspaces": 211,
                    "projects": 107,
                    "publications": 108,
                    "storedBytes": 109,
                },
                {
                    "day": "2026-12-07",
                    "users": 1,
                    "signUps": 2,
                    "builds": 3,
                    "active30Days": 4,
                    "workspaces": 13,
                    "projects": 8,
                    "publications": 9,
                    "storedBytes": 10,
                },
            ],
        })
    );
}
