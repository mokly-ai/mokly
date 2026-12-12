//! A sandbox interval records each part against its own pool period.

use chrono::{DateTime, Duration, Utc};
use diesel::prelude::*;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_db::schema::agent_usage::agent_usage_entries;
use mkc_domain::values::Plan;
use uuid::Uuid;

use super::agent_usage_support::{Ledger, time, verified_policy};

#[test]
fn one_free_interval_spans_the_midnight_reset() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::default();
    let (workspace, _) = db.workspace(Plan::Free);
    let reset = time(31) + Duration::days(1);
    let start = reset - Duration::seconds(30);
    let end = reset + Duration::seconds(30);
    let interval = Uuid::now_v7();
    let branch = Uuid::now_v7();

    let charge = || {
        db.transaction(|queries| {
            policy
                .charge_sandbox_time(queries, interval, workspace, branch, start, end)
                .unwrap()
        })
    };
    let first = charge();
    assert_eq!(first.split.pool_seconds, 60);
    assert_eq!(first.pool.period_start, reset);
    assert_eq!(first.pool.seconds_used, 30);
    let previous = db.transaction(|queries| policy.agent_pool(queries, workspace, start).unwrap());
    assert_eq!(previous.seconds_used, 30);
    assert_eq!(charge(), first);
    assert_eq!(
        slices(&db, interval),
        vec![(start, Some(30)), (reset, Some(30))]
    );
}

#[test]
fn one_team_interval_spans_renewal_and_replays_after_confirmation() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (workspace, _) = db.workspace(Plan::Team);
    let reset = time(15);
    db.subscription(workspace, time(2), reset, false);
    let start = reset - Duration::seconds(30);
    let end = reset + Duration::seconds(30);
    let interval = Uuid::now_v7();
    let branch = Uuid::now_v7();

    let charge = || {
        db.transaction(|queries| {
            policy
                .charge_sandbox_time(queries, interval, workspace, branch, start, end)
                .unwrap()
        })
    };
    let first = charge();
    assert_eq!(first.split.pool_seconds, 60);
    assert_eq!(first.pool.period_start, reset);
    assert_eq!(first.pool.seconds_used, 30);
    let saved = slices(&db, interval);
    assert_eq!(saved, vec![(start, Some(30)), (reset, Some(30))]);

    db.subscription(workspace, reset, time(29), false);
    let replay = charge();
    assert_eq!(replay.split, first.split);
    assert_eq!(replay.pool.resets_at, time(29));
    assert_eq!(replay.pool.seconds_used, 30);
    assert_eq!(slices(&db, interval), saved);
    let previous = db.transaction(|queries| policy.agent_pool(queries, workspace, start).unwrap());
    assert_eq!(previous.period_start, time(2));
    assert_eq!(previous.seconds_used, 30);
}

fn slices(db: &Ledger, interval: Uuid) -> Vec<(DateTime<Utc>, Option<i64>)> {
    agent_usage_entries::table
        .filter(agent_usage_entries::sandbox_interval_id.eq(interval))
        .order(agent_usage_entries::occurred_at)
        .select((
            agent_usage_entries::occurred_at,
            agent_usage_entries::seconds,
        ))
        .load(&mut db.connection())
        .unwrap()
}
