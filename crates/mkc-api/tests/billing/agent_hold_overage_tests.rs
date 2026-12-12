//! A Team hold past a spent pool takes the workspace's overage room.

use mkc_billing::agent_usage::CreditHold;
use mkc_billing::entitlements::Entitlements;
use mkc_domain::values::Plan;
use uuid::Uuid;

use super::agent_hold_tests::{LARGEST, hold, request};
use super::agent_usage_support::{Ledger, model, time, verified_policy};

#[test]
fn a_team_hold_past_a_spent_pool_takes_the_overage_room() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(1), time(29), false);
    db.limit(team, 5);
    db.transaction(|queries| {
        policy
            .charge_model_usage(queries, Uuid::now_v7(), team, payer, &model(800), time(5))
            .unwrap()
    });

    let holds = [(); 3].map(|()| hold(&db, &policy, &request(team, payer, time(6))));

    // The pool of 8 dollars is spent, and 5 dollars of overage room are left,
    // so the second hold starts while 2 dollars are left, and the third waits.
    assert_eq!(
        holds,
        [
            CreditHold::Held(LARGEST),
            CreditHold::Held(LARGEST),
            CreditHold::Busy
        ]
    );
}
