//! The answer of a held request also takes the Mokly credits that grew while
//! it ran, as long as they can pay its period. It keeps the overage that its
//! hold counted, also with no verified overage price at its charge, and bills
//! no other overage with no such price, after the overage stop of a workspace
//! delete, or on a period from the calendar. A new subscription ends the
//! period that its hold took, and no other.

use chrono::{Months, TimeDelta};
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::agent_credit_holds::HeldCredits;
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mkc_store_interface::billing_state::SubscriptionStatus;
use uuid::Uuid;

use super::agent_held_charge_tests::{DOLLAR, charge_answer, held};
use super::agent_hold_tests::request;
use super::agent_usage_support::{Ledger, model, time, verified_policy};

/// Charge `cents` of model use to the pool of `team` on Dec 5, under the
/// entry `id`.
fn spend(
    db: &Ledger,
    policy: &DatabaseEntitlements,
    team: OrganizationId,
    payer: UserId,
    id: Uuid,
    cents: u64,
) {
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, id, team, payer, &model(cents), time(5))
            .unwrap()
    });
}

fn set_status(db: &Ledger, team: OrganizationId, status: SubscriptionStatus) {
    db.transaction(|queries| {
        let mut subscription = queries.billing_subscription(team).unwrap().unwrap();
        subscription.status = status;
        subscription.version += 1;
        queries.save_billing_subscription(&subscription).unwrap();
    });
}

/// The split of an answer of 3 US dollars of which the pool pays 1.
fn last_dollar_of_the_pool(overage_dollars: i64) -> AgentChargeSplit {
    AgentChargeSplit {
        pool_nanocents: DOLLAR,
        overage_nanocents: overage_dollars * DOLLAR,
        absorbed_nanocents: (2 - overage_dollars) * DOLLAR,
        ..AgentChargeSplit::default()
    }
}

#[test]
fn a_held_answer_bills_overage_under_a_limit_that_the_owner_raised() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.limit(team, 5);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // The hold counted a limit of 0, and the owner raised it to 5 dollars
    // while the request ran in the same period.
    assert_eq!(split, last_dollar_of_the_pool(2));
}

#[test]
fn a_held_answer_takes_the_pool_of_an_editor_seat_added_since() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.member(team, db.user(), Role::Member);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // The hold counted the pool of one Editor, 8 dollars, of which 1 was
    // left; the second Editor adds 8 more.
    assert_eq!(
        split,
        AgentChargeSplit {
            pool_nanocents: 3 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
}

#[test]
fn a_held_answer_bills_no_overage_after_a_workspace_delete_stops_it() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.transaction(|queries| queries.stop_agent_overage(team, time(6)).unwrap());
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    assert_eq!(split, last_dollar_of_the_pool(0));
}

#[test]
fn a_held_answer_of_a_period_from_the_calendar_bills_no_overage() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    set_status(&db, team, SubscriptionStatus::Incomplete);
    db.limit(team, 5);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    set_status(&db, team, SubscriptionStatus::Active);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // With no live subscription, the hold took the calendar month, whose
    // overage Stripe never bills, also once the subscription is live.
    assert!(matches!(
        pool_hold.credits,
        HeldCredits::Pool(pool) if !pool.stripe_period && pool.period_start == time(1)
    ));
    assert_eq!(split, last_dollar_of_the_pool(0));
}

#[test]
fn a_held_answer_bills_no_overage_without_a_verified_price() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::new(None);
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    assert_eq!(split, last_dollar_of_the_pool(0));
}

#[test]
fn a_held_answer_counts_no_use_of_the_subscription_that_replaced_its_own() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 50);
    let first = Uuid::now_v7();
    spend(&db, &policy, team, payer, first, 1000);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    let restart = time(6) + TimeDelta::hours(1);
    db.subscription(team, restart, restart + Months::new(1), false);
    let later = Uuid::now_v7();
    db.transaction(|queries| {
        policy
            .charge_model_usage(
                queries,
                later,
                team,
                payer,
                &model(1000),
                restart + TimeDelta::hours(1),
            )
            .unwrap()
    });
    let id = Uuid::now_v7();
    let split = charge_answer(&db, &policy, id, &pool_hold, &model(300));

    // Stripe deleted the subscription and the owner subscribed again while
    // the request ran. The new subscription ends the old period at its start,
    // so the answer counts none of the new period's use: of the 3 dollars, its
    // report holds 300 cents, after the 200 that the period already reported.
    let ended =
        db.transaction(|queries| queries.agent_pool_period(team, time(1)).unwrap().unwrap());
    assert_eq!(
        split,
        AgentChargeSplit {
            overage_nanocents: 3 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(
        db.reports(),
        vec![
            (first, 200, time(1), time(5)),
            (id, 300, time(1), time(6)),
            (later, 200, restart, restart + TimeDelta::hours(1)),
        ]
    );
    assert_eq!(ended.end, restart);
}

#[test]
fn a_held_answer_keeps_the_limit_of_its_hold_after_a_new_subscription() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 3);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 1000);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    let restart = time(6) + TimeDelta::hours(1);
    db.subscription(team, restart, restart + Months::new(1), false);
    db.limit(team, 50);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // The new subscription's limit of 50 dollars does not reach the period
    // that the old one paid: the answer bills the 1 dollar that is left of
    // the limit of 3 that its hold counted.
    assert_eq!(
        split,
        AgentChargeSplit {
            overage_nanocents: DOLLAR,
            absorbed_nanocents: 2 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
}

#[test]
fn a_held_answer_keeps_its_counted_overage_with_no_verified_price_at_its_charge() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    let unverified = DatabaseEntitlements::new(None);
    let split = charge_answer(&db, &unverified, Uuid::now_v7(), &pool_hold, &model(300));

    assert_eq!(split, last_dollar_of_the_pool(2));
}

#[test]
fn a_new_period_keeps_the_end_of_a_pool_that_ended_before_it() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(10), false);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 100);
    db.subscription(team, time(10), time(20), false);

    db.subscription(team, time(20), time(29), false);

    let first = db.transaction(|queries| queries.agent_pool_period(team, time(1)).unwrap());
    assert_eq!(first.map(|period| period.end), Some(time(10)));
}

#[test]
fn a_live_subscription_keeps_the_calendar_period_of_a_held_answer() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    set_status(&db, team, SubscriptionStatus::Incomplete);
    spend(&db, &policy, team, payer, Uuid::now_v7(), 700);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    db.subscription(team, time(2), time(29), false);
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300));

    // The Stripe period from day 2 ends no pool from the calendar, so the
    // answer still counts the 7 dollars that its period charged on day 5.
    assert_eq!(split, last_dollar_of_the_pool(0));
}
