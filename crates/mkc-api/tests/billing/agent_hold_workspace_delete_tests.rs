//! A hold outlives a delete of its workspace: a trial hold keeps counting
//! against its payer's trial credit, and its answer spends it; a pool hold's
//! answer is absorbed; and a new hold of the payer prunes the expired holds of
//! the deleted workspace.

use chrono::TimeDelta;
use mkc_billing::agent_usage::CreditHold;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use mokly_test_support::capture::Trace;
use tracing::Level;
use uuid::Uuid;

use super::agent_held_charge_tests::{DOLLAR, charge_answer, held};
use super::agent_hold_tests::{LARGEST, hold, request};
use super::agent_usage_support::{Ledger, model, time, verified_policy};

fn delete_workspace(db: &Ledger, workspace: OrganizationId) {
    db.transaction(|queries| queries.delete_organization(workspace).unwrap());
}

fn trial_spent(db: &Ledger, payer: UserId) -> i64 {
    db.transaction(|queries| queries.trial_credit_spent(payer).unwrap())
}

/// A payer with a Free workspace to delete and another Free workspace.
fn two_free_workspaces(db: &Ledger) -> (OrganizationId, OrganizationId, UserId) {
    let (deleted, payer) = db.workspace(Plan::Free);
    let (other, _) = db.workspace(Plan::Free);
    db.member(other, payer, Role::Member);
    (deleted, other, payer)
}

#[test]
fn a_trial_holds_answer_after_its_workspace_delete_spends_the_trial_credit() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (deleted, other, payer) = two_free_workspaces(&db);
    let mut whole_trial = request(deleted, payer, time(6));
    whole_trial.largest_cost_nanocents = 5 * DOLLAR;
    let trial_hold = held(&db, &policy, &whole_trial);

    delete_workspace(&db, deleted);
    let waiting = hold(&db, &policy, &request(other, payer, time(6)));
    let split = charge_answer(&db, &policy, Uuid::now_v7(), &trial_hold, &model(300));
    let after_the_answer = hold(&db, &policy, &request(other, payer, time(6)));

    // The hold of the deleted workspace keeps the whole trial credit until
    // its answer spends 3 of the 5 dollars, with no ledger entry, because the
    // ledger of the workspace is gone.
    assert_eq!(waiting, CreditHold::Busy);
    assert_eq!(
        split,
        AgentChargeSplit {
            trial_nanocents: 3 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(trial_spent(&db, payer), 3 * DOLLAR);
    assert_eq!(db.entry_count(), 0);
    assert_eq!(after_the_answer, CreditHold::Held(LARGEST));
}

#[test]
fn a_pool_holds_answer_after_its_workspace_delete_is_absorbed() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    let pool_hold = held(&db, &policy, &request(team, payer, time(6)));

    delete_workspace(&db, team);
    let trace = Trace::default();
    let split =
        trace.in_scope(|| charge_answer(&db, &policy, Uuid::now_v7(), &pool_hold, &model(300)));

    let warnings: Vec<_> = trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::WARN)
        .map(|event| event.fields)
        .collect();
    assert_eq!(
        split,
        AgentChargeSplit {
            absorbed_nanocents: 3 * DOLLAR,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(
        warnings,
        [vec![
            (
                "message".to_owned(),
                "absorbed a held answer of a deleted workspace".to_owned(),
            ),
            ("organization".to_owned(), team.to_string()),
            ("absorbed_nanocents".to_owned(), (3 * DOLLAR).to_string()),
        ]]
    );
    assert_eq!(trial_spent(&db, payer), 0);
    assert_eq!(db.entry_count(), 0);
    assert_eq!(db.reports(), []);
}

#[test]
fn a_new_hold_of_the_payer_prunes_the_expired_holds_of_a_deleted_workspace() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (deleted, other, payer) = two_free_workspaces(&db);
    let first = request(deleted, payer, time(6));
    hold(&db, &policy, &first);
    delete_workspace(&db, deleted);
    let kept_until = time(6) + TimeDelta::hours(26);

    hold(
        &db,
        &policy,
        &request(other, payer, kept_until - TimeDelta::seconds(1)),
    );
    let kept = db.transaction(|queries| queries.agent_credit_hold(first.request_id).unwrap());
    hold(
        &db,
        &policy,
        &request(other, payer, kept_until + TimeDelta::seconds(1)),
    );
    let pruned = db.transaction(|queries| queries.agent_credit_hold(first.request_id).unwrap());

    assert_eq!(kept.map(|hold| hold.organization), Some(deleted));
    assert_eq!(pruned, None);
}
