//! Team credit states use the exact ledger balance and billable overage room.

use mkc_billing::agent_usage::{ModelUsage, TeamCreditState};
use mkc_billing::entitlements::Entitlements;
use mkc_domain::values::Plan;
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy};

#[test]
fn team_credit_state_follows_exact_credits_and_billable_overage_room() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 1);
    let mut subcent = model(799);
    subcent.tokens.input = Some(1);
    let charge = |usage: &ModelUsage, day| {
        db.transaction(|queries| {
            policy
                .charge_model_usage(queries, Uuid::now_v7(), team, payer, usage, time(day))
                .unwrap()
        })
    };
    let read =
        |day| db.transaction(|queries| policy.read_agent_pool(queries, team, time(day)).unwrap());

    charge(&subcent, 2);
    let pool = read(2);
    assert_eq!(pool.credits_left_cents, Some(0));
    assert_eq!(pool.team_credit_state, Some(TeamCreditState::Pool));

    charge(&model(1), 3);
    let overage = read(3);
    assert_eq!(overage.team_credit_state, Some(TeamCreditState::Overage));
    assert_eq!(overage.overage_spent_cents, Some(1));
    assert_eq!(overage.overage_limit_cents, Some(100));

    charge(&model(100), 4);
    let spent = read(4);
    assert_eq!(spent.team_credit_state, Some(TeamCreditState::Spent));
    assert_eq!(spent.overage_spent_cents, Some(100));
}
