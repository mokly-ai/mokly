//! The answer of a held request charges the credits and the period that its
//! hold took, also after an upgrade, a return to Free by time or by Stripe's
//! event of the deleted subscription, a lower overage limit, a removed Editor
//! seat, a renewal, or a new period end that Stripe confirms.

use chrono::{Months, TimeDelta};
use mkc_billing::agent_usage::{CreditHold, CreditHoldRequest, ModelUsage};
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::agent_credit_holds::{AgentCreditHold, HeldCredits};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mkc_store_interface::billing_state::SubscriptionStatus;
use uuid::Uuid;

use super::agent_hold_tests::{hold, request};
use super::agent_usage_support::{Ledger, model, time, verified_policy};

/// One US dollar in nanocents.
pub(super) const DOLLAR: i64 = 100_000_000_000;

/// Hold `request`, and read its hold back.
pub(super) fn held(
    db: &Ledger,
    policy: &DatabaseEntitlements,
    request: &CreditHoldRequest,
) -> AgentCreditHold {
    assert!(matches!(hold(db, policy, request), CreditHold::Held(_)));
    db.transaction(|queries| {
        queries
            .agent_credit_hold(request.request_id)
            .unwrap()
            .unwrap()
    })
}

/// Charge the answer of `hold` under the entry `id`, and end the hold, as
/// the usage sink does.
pub(super) fn charge_answer(
    db: &Ledger,
    policy: &DatabaseEntitlements,
    id: Uuid,
    hold: &AgentCreditHold,
    usage: &ModelUsage,
) -> AgentChargeSplit {
    db.transaction(|queries| {
        let split = policy
            .charge_held_model_usage(queries, id, hold, usage)
            .unwrap();
        queries.delete_agent_credit_hold(hold.request_id).unwrap();
        split
    })
}

/// Spend the whole pool of 8 US dollars of a Team workspace with one Editor.
fn spend_pool(db: &Ledger, policy: &DatabaseEntitlements, team: OrganizationId, payer: UserId) {
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), team, payer, &model(800), time(2))
            .unwrap()
    });
}

fn set_plan(db: &Ledger, workspace: OrganizationId, plan: Plan) {
    db.transaction(|queries| {
        let mut organization = queries.organization(workspace).unwrap().unwrap();
        organization.plan = plan;
        organization.version += 1;
        queries.save_organization(&organization).unwrap();
    });
}

fn overage(dollars: i64) -> AgentChargeSplit {
    AgentChargeSplit {
        overage_nanocents: dollars * DOLLAR,
        ..AgentChargeSplit::default()
    }
}

#[test]
fn a_trial_holds_answer_spends_the_trial_credit_after_an_upgrade() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (workspace, payer) = db.workspace(Plan::Free);
    let trial_hold = held(&db, &policy, &request(workspace, payer, time(6)));

    set_plan(&db, workspace, Plan::Team);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &trial_hold, &model(300));

    let pool =
        db.transaction(|queries| policy.read_agent_pool(queries, workspace, time(6)).unwrap());
    let spent = db.transaction(|queries| queries.trial_credit_spent(payer).unwrap());
    assert_eq!(trial_hold.credits, HeldCredits::Trial);
    assert_eq!(
        split,
        AgentChargeSplit {
            trial_nanocents: 3 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(spent, 3 * DOLLAR);
    assert_eq!(pool.credits_used_cents, Some(0));
}

#[test]
fn a_pool_holds_answer_charges_its_team_period_after_the_period_returns_to_free() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(10), true);
    db.limit(team, 5);
    spend_pool(&db, &policy, team, payer);
    let started = time(10) - TimeDelta::hours(1);
    let pool_hold = held(&db, &policy, &request(team, payer, started));

    let after_the_end = held(
        &db,
        &policy,
        &request(team, payer, time(10) + TimeDelta::hours(1)),
    );
    let id = Uuid::now_v7();
    let split = charge_answer(&db, &policy, id, &pool_hold, &model(300));

    // The new request after the end takes the trial credit, and the answer
    // of the request that started before it bills the overage of the ended
    // Team period, at the time of the request's start.
    assert_eq!(after_the_end.credits, HeldCredits::Trial);
    assert_eq!(split, overage(3));
    assert_eq!(db.reports(), vec![(id, 300, time(1), started)]);
}

#[test]
fn a_pool_holds_answer_charges_its_team_period_after_stripe_deletes_the_subscription() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    spend_pool(&db, &policy, team, payer);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.transaction(|queries| {
        let mut subscription = queries.billing_subscription(team).unwrap().unwrap();
        subscription.status = SubscriptionStatus::Canceled;
        subscription.version += 1;
        queries.save_billing_subscription(&subscription).unwrap();
    });
    set_plan(&db, team, Plan::Free);
    let on_free = held(&db, &policy, &request(team, payer, time(6)));
    let id = Uuid::now_v7();
    let split = charge_answer(&db, &policy, id, &pool_hold, &model(300));

    assert_eq!(on_free.credits, HeldCredits::Trial);
    assert_eq!(split, overage(3));
    assert_eq!(db.reports(), vec![(id, 300, time(1), time(6))]);
}

#[test]
fn a_lower_overage_limit_still_bills_the_overage_that_a_hold_counted() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    spend_pool(&db, &policy, team, payer);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.limit(team, 1);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));
    let next = hold(&db, &policy, &request(team, payer, time(6)));

    // The answer bills the 3 dollars of overage that its hold counted under
    // the limit of 5, past the new limit of 1, which then refuses new holds.
    assert_eq!(split, overage(3));
    assert_eq!(next, CreditHold::Spent);
}

#[test]
fn a_removed_editor_seat_keeps_the_pool_that_a_hold_counted() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    let seat = db.member(team, db.user(), Role::Member);
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), team, payer, &model(1400), time(5))
            .unwrap()
    });
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.transaction(|queries| queries.delete_member(seat).unwrap());
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // The hold counted the pool of two Editors, 16 dollars, of which 2 were
    // left. One Editor's pool of 8 is already spent, but the answer still
    // takes the 2 dollars, and the workspace has no overage room.
    assert!(matches!(
        pool_hold.credits,
        HeldCredits::Pool(pool) if pool.included_nanocents == 16 * DOLLAR
    ));
    assert_eq!(
        split,
        AgentChargeSplit {
            pool_nanocents: 2 * DOLLAR,
            absorbed_nanocents: DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
}

#[test]
fn an_answer_across_a_renewal_charges_the_period_of_its_request() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(10), false);
    db.limit(team, 5);
    spend_pool(&db, &policy, team, payer);
    let started = time(10) - TimeDelta::hours(1);
    let pool_hold = held(&db, &policy, &request(team, payer, started));

    db.subscription(team, time(10), time(20), false);
    let id = Uuid::now_v7();
    let split = charge_answer(&db, &policy, id, &pool_hold, &model(300));

    let renewed =
        db.transaction(|queries| policy.read_agent_pool(queries, team, time(11)).unwrap());
    assert_eq!(split, overage(3));
    assert_eq!(db.reports(), vec![(id, 300, time(1), started)]);
    assert_eq!(renewed.credits_used_cents, Some(0));
}

#[test]
fn an_answer_keeps_the_period_end_that_stripe_confirmed_after_its_hold() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(2), time(15), false);
    db.limit(team, 1);
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), team, payer, &model(800), time(16))
            .unwrap()
    });
    let pool_hold = held(&db, &policy, &request(team, payer, time(16)));

    db.subscription(team, time(15), time(29), false);
    let id = Uuid::now_v7();
    let split = charge_answer(&db, &policy, id, &pool_hold, &model(300));

    // Before Stripe's dates arrived, the hold took the period from the last
    // end with a temporary end a month later. The charge reads the end that
    // Stripe confirmed since, and its overage report keeps it.
    let period =
        db.transaction(|queries| queries.agent_pool_period(team, time(15)).unwrap().unwrap());
    assert!(matches!(
        pool_hold.credits,
        HeldCredits::Pool(pool) if pool.period_end == time(15) + Months::new(1)
    ));
    assert_eq!(
        split,
        AgentChargeSplit {
            overage_nanocents: DOLLAR,
            absorbed_nanocents: 2 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(db.reports(), vec![(id, 100, time(15), time(16))]);
    assert_eq!(period.end, time(29));
}
