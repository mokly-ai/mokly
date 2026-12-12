//! Holds of Mokly credits against the migrated Postgres store: parallel holds
//! of one payer, holds that end early, separate trial and pool credits, a
//! spent pool, and the expiry of a hold.

use std::sync::{Arc, Barrier};
use std::thread;

use chrono::{DateTime, TimeDelta, Utc};
use mkc_billing::agent_usage::{CreditHold, CreditHoldRequest};
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::error::ErrorResultExt;
use mkc_store_interface::store::{Callback, Store};
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy};

/// A new account's trial credit, 5 US dollars, in nanocents.
const TRIAL: i64 = 500_000_000_000;
/// The largest cost of each request of these tests, 3 US dollars.
pub(super) const LARGEST: i64 = 300_000_000_000;

pub(super) fn request(
    organization: OrganizationId,
    payer: UserId,
    at: DateTime<Utc>,
) -> CreditHoldRequest {
    CreditHoldRequest {
        request_id: Uuid::now_v7(),
        turn_id: Uuid::now_v7(),
        organization,
        payer,
        largest_cost_nanocents: LARGEST,
        at,
    }
}

/// A request whose largest cost is `dollars` US dollars.
fn costing(dollars: i64, organization: OrganizationId, payer: UserId) -> CreditHoldRequest {
    CreditHoldRequest {
        largest_cost_nanocents: dollars * 100_000_000_000,
        ..request(organization, payer, time(6))
    }
}

pub(super) fn hold(
    db: &Ledger,
    policy: &DatabaseEntitlements,
    request: &CreditHoldRequest,
) -> CreditHold {
    db.transaction(|queries| policy.hold_mokly_credits(queries, request).unwrap())
}

/// End the hold of `request`, as the end of a failed answer does.
fn end(db: &Ledger, request: &CreditHoldRequest) {
    db.transaction(|queries| {
        queries
            .delete_agent_credit_hold(request.request_id)
            .unwrap()
    });
}

/// Run one hold of each request at once, each in its own transaction.
fn hold_at_once(
    store: &Arc<dyn Store>,
    policy: &Arc<DatabaseEntitlements>,
    requests: Vec<CreditHoldRequest>,
) -> Vec<CreditHold> {
    let start = Arc::new(Barrier::new(requests.len()));
    let threads: Vec<_> = requests
        .into_iter()
        .map(|request| {
            let (store, policy, start) = (store.clone(), policy.clone(), start.clone());
            thread::spawn(move || {
                start.wait();
                let mut outcome = None;
                store
                    .transaction(&mut Callback(&mut |queries| {
                        outcome = Some(
                            policy
                                .hold_mokly_credits(queries, &request)
                                .context("hold")?,
                        );
                        Ok(())
                    }))
                    .unwrap();
                outcome.unwrap()
            })
        })
        .collect();
    let mut outcomes: Vec<_> = threads
        .into_iter()
        .map(|thread| thread.join().unwrap())
        .collect();
    outcomes.sort_by_key(|outcome| match outcome {
        CreditHold::Held(nanocents) => -nanocents,
        CreditHold::Busy => 1,
        CreditHold::Spent => 2,
    });
    outcomes
}

#[test]
fn parallel_holds_of_one_team_start_only_while_a_credit_is_left() {
    let Some(db) = Ledger::open() else { return };
    let (team, payer) = db.workspace(Plan::Team);
    let policy = Arc::new(verified_policy());
    let requests = (0..5).map(|_| request(team, payer, time(6))).collect();

    let outcomes = hold_at_once(&db.store, &policy, requests);

    // Of 8 dollars, the third hold of 3 starts while 2 dollars are left, so
    // the three pass the pool by 1 dollar, less than one request; the other
    // two wait.
    assert_eq!(
        outcomes,
        [
            CreditHold::Held(LARGEST),
            CreditHold::Held(LARGEST),
            CreditHold::Held(LARGEST),
            CreditHold::Busy,
            CreditHold::Busy,
        ]
    );
}

#[test]
fn a_hold_that_ends_early_lets_no_second_request_past_the_credits() {
    let Some(db) = Ledger::open() else { return };
    let (team, payer) = db.workspace(Plan::Team);
    let policy = verified_policy();
    let small = costing(3, team, payer);
    let large = costing(20, team, payer);
    let second_large = costing(20, team, payer);
    let fitting = costing(2, team, payer);

    let held_small = hold(&db, &policy, &small);
    let held_large = hold(&db, &policy, &large);
    end(&db, &small);
    let waiting_large = hold(&db, &policy, &second_large);
    let waiting_fit = hold(&db, &policy, &fitting);
    end(&db, &large);
    let after_end = hold(&db, &policy, &second_large);

    // The large request starts while 5 of the 8 dollars are left, and its
    // hold keeps its whole cost of 20 dollars after the small one ends. So
    // nothing else starts until it ends.
    assert_eq!(
        [
            held_small,
            held_large,
            waiting_large,
            waiting_fit,
            after_end
        ],
        [
            CreditHold::Held(LARGEST),
            CreditHold::Held(2_000_000_000_000),
            CreditHold::Busy,
            CreditHold::Busy,
            CreditHold::Held(2_000_000_000_000),
        ]
    );
}

#[test]
fn a_trial_hold_counts_in_each_free_workspace_of_its_payer() {
    let Some(db) = Ledger::open() else { return };
    let (first, payer) = db.workspace(Plan::Free);
    let (second, _) = db.workspace(Plan::Free);
    db.member(second, payer, Role::Member);
    let policy = verified_policy();

    let first_hold = hold(&db, &policy, &request(first, payer, time(6)));
    let second_hold = hold(&db, &policy, &request(second, payer, time(6)));
    let waiting = hold(&db, &policy, &request(first, payer, time(6)));

    // The second hold starts while 2 of the 5 dollars are left.
    assert_eq!(first_hold, CreditHold::Held(LARGEST));
    assert_eq!(second_hold, CreditHold::Held(LARGEST));
    assert_eq!(waiting, CreditHold::Busy);
}

#[test]
fn a_members_trial_holds_and_team_holds_take_separate_credits() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (free, member) = db.workspace(Plan::Free);
    let (team, _) = db.workspace(Plan::Team);
    db.member(team, member, Role::Member);
    let mut whole_trial = request(free, member, time(6));
    whole_trial.largest_cost_nanocents = TRIAL;

    let whole_team_pool = costing(16, team, member);

    let on_team = hold(&db, &policy, &whole_team_pool);
    let on_trial = hold(&db, &policy, &whole_trial);
    db.transaction(|queries| {
        let mut workspace = queries.organization(free).unwrap().unwrap();
        workspace.plan = Plan::Team;
        workspace.version += 1;
        queries.save_organization(&workspace).unwrap();
    });
    whole_trial.request_id = Uuid::now_v7();
    let first_on_new_pool = hold(&db, &policy, &whole_trial);
    whole_trial.request_id = Uuid::now_v7();
    let second_on_new_pool = hold(&db, &policy, &whole_trial);

    // The Team hold of 16 dollars leaves the member's trial credit whole.
    // After the upgrade, the trial hold of 5 dollars leaves the new pool of 8
    // dollars whole, so a second request starts while 3 dollars are left.
    assert_eq!(on_team, CreditHold::Held(2 * 800_000_000_000));
    assert_eq!(on_trial, CreditHold::Held(TRIAL));
    assert_eq!(first_on_new_pool, CreditHold::Held(TRIAL));
    assert_eq!(second_on_new_pool, CreditHold::Held(TRIAL));
}

#[test]
fn spent_credits_take_no_hold() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, owner) = db.workspace(Plan::Team);
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), team, owner, &model(800), time(5))
            .unwrap()
    });
    let (free, member) = db.workspace(Plan::Free);
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), free, member, &model(500), time(5))
            .unwrap()
    });

    assert_eq!(
        hold(&db, &policy, &request(team, owner, time(6))),
        CreditHold::Spent
    );
    assert_eq!(
        hold(&db, &policy, &request(free, member, time(6))),
        CreditHold::Spent
    );
}

#[test]
fn a_hold_stops_counting_two_hours_after_its_request_starts() {
    let Some(db) = Ledger::open() else { return };
    let (free, payer) = db.workspace(Plan::Free);
    let policy = verified_policy();
    let mut whole = request(free, payer, time(6));
    whole.largest_cost_nanocents = TRIAL;
    assert_eq!(hold(&db, &policy, &whole), CreditHold::Held(TRIAL));

    let before = time(6) + TimeDelta::hours(2) - TimeDelta::seconds(1);
    let at_expiry = time(6) + TimeDelta::hours(2);

    assert_eq!(
        hold(&db, &policy, &request(free, payer, before)),
        CreditHold::Busy
    );
    assert_eq!(
        hold(&db, &policy, &request(free, payer, at_expiry)),
        CreditHold::Held(LARGEST)
    );
}

#[test]
fn an_expired_hold_stays_a_day_for_a_late_record_then_a_new_hold_prunes_it() {
    let Some(db) = Ledger::open() else { return };
    let (team, payer) = db.workspace(Plan::Team);
    let policy = verified_policy();
    let member = db.user();
    db.member(team, member, Role::Member);
    let first = request(team, member, time(6));
    hold(&db, &policy, &first);
    let kept_until = time(6) + TimeDelta::hours(26);

    hold(
        &db,
        &policy,
        &request(team, payer, kept_until - TimeDelta::seconds(1)),
    );
    let kept = db.transaction(|queries| queries.agent_credit_hold(first.request_id).unwrap());
    hold(
        &db,
        &policy,
        &request(team, payer, kept_until + TimeDelta::seconds(1)),
    );
    let pruned = db.transaction(|queries| queries.agent_credit_hold(first.request_id).unwrap());

    assert_eq!(
        kept.map(|hold| (hold.payer, hold.nanocents)),
        Some((member, LARGEST))
    );
    assert_eq!(pruned, None);
}
