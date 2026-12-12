//! Agent pool periods and included sandbox time in Postgres.

use chrono::Duration;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy};

#[test]
fn team_inclusion_follows_current_editors_and_ignores_a_brief_seat() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::default();
    let (team, payer) = db.workspace(Plan::Team);
    let pool = || db.transaction(|queries| policy.agent_pool(queries, team, time(2)).unwrap());
    assert_eq!(
        (pool().minutes_included, pool().credits_included_cents),
        (1_200, Some(800))
    );
    let collaborator = db.user();
    db.member(team, collaborator, Role::Reviewer);
    let editor = db.user();
    let editor_seat = db.member(team, editor, Role::Member);
    let grown = pool();
    assert_eq!(
        (grown.minutes_included, grown.credits_included_cents),
        (2_400, Some(1_600))
    );
    let charge_id = Uuid::now_v7();
    let charge = || {
        db.transaction(|queries| {
            policy
                .charge_model_usage(queries, charge_id, team, payer, &model(900), time(2))
                .unwrap()
        })
    };
    let original = charge();
    assert_eq!(original.split.pool_nanocents, 900_000_000_000);
    db.transaction(|queries| queries.delete_member(editor_seat).unwrap());
    let reduced = pool();
    assert_eq!(
        (reduced.minutes_included, reduced.credits_included_cents),
        (1_200, Some(800))
    );
    assert_eq!(reduced.credits_left_cents, Some(0));
    assert_eq!(reduced.credits_used_cents, Some(900));
    assert_eq!(charge().split, original.split);
    let brief = db.member(team, db.user(), Role::Member);
    db.transaction(|queries| queries.delete_member(brief).unwrap());
    assert_eq!(pool(), reduced);
    let next = db.transaction(|queries| policy.agent_pool(queries, team, grown.resets_at).unwrap());
    assert_eq!(
        (next.minutes_included, next.credits_included_cents),
        (1_200, Some(800))
    );
    assert_eq!(next.period_start, grown.resets_at);
}

#[test]
fn free_minutes_count_each_second_and_the_calendar_month_resets_them() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::default();
    let (free, _) = db.workspace(Plan::Free);
    let branch = Uuid::now_v7();
    let first_id = Uuid::now_v7();
    let rollover_id = Uuid::now_v7();
    db.transaction(|queries| {
        let first = policy
            .charge_sandbox_time(
                queries,
                first_id,
                free,
                branch,
                time(30),
                time(30) + Duration::seconds(17_999),
            )
            .unwrap();
        assert_eq!(first.split.pool_seconds, 17_999);
        assert_eq!(first.pool.minutes_used, 299);
        assert!(
            policy
                .sandbox_time_available(queries, free, time(30))
                .unwrap()
        );
        let last = policy
            .charge_sandbox_time(
                queries,
                rollover_id,
                free,
                branch,
                time(31),
                time(31) + Duration::seconds(2),
            )
            .unwrap();
        assert_eq!(
            last.split,
            AgentChargeSplit {
                pool_seconds: 1,
                absorbed_nanocents: 5_000_000,
                ..AgentChargeSplit::default()
            }
        );
        assert_eq!(last.pool.seconds_used, 18_001);
        assert!(last.pool.minutes_spent);
        assert!(
            !policy
                .sandbox_time_available(queries, free, time(31))
                .unwrap()
        );
        let january = policy
            .agent_pool(queries, free, last.pool.resets_at)
            .unwrap();
        assert_eq!(january.seconds_used, 0);
        assert_eq!(january.seconds_included, 18_000);
        assert!(!january.minutes_spent);
    });
}

#[test]
fn downgrade_counts_team_minutes_in_the_free_calendar_month() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, _) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(15), true);
    db.limit(team, 3);
    let branch = Uuid::now_v7();
    let previous_id = Uuid::now_v7();
    let current_id = Uuid::now_v7();
    db.transaction(|queries| {
        policy
            .charge_sandbox_time(
                queries,
                previous_id,
                team,
                branch,
                time(1) - Duration::seconds(61),
                time(1) - Duration::seconds(1),
            )
            .unwrap();
        let paid = policy
            .charge_sandbox_time(
                queries,
                current_id,
                team,
                branch,
                time(15) - Duration::seconds(18_061),
                time(15) - Duration::seconds(1),
            )
            .unwrap();
        assert_eq!(paid.pool.plan, Plan::Team);
        assert_eq!(paid.pool.resets_at, time(15));
    });
    let free = db.transaction(|queries| policy.agent_pool(queries, team, time(15)).unwrap());
    assert_eq!(free.plan, Plan::Free);
    assert_eq!(free.period_start, time(1));
    assert_eq!(free.minutes_used, 301);
    assert_eq!(free.minutes_included, 300);
    assert_eq!(free.overage_limit_cents, None);
    assert!(free.minutes_spent);
}
