//! The usage policy against the migrated Postgres store.

use chrono::Duration;
use diesel::prelude::*;
use mkc_billing::entitlements::{DatabaseEntitlements, Entitlements};
use mkc_db::schema::agent_usage::agent_usage_entries;
use mkc_domain::values::{Plan, Role};
use mkc_store_interface::agent_usage::AgentChargeSplit;
use uuid::Uuid;

use super::agent_usage_support::{Ledger, model, time, verified_policy};

#[test]
fn team_charges_credits_then_overage_then_absorbs_the_rest() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, payer) = db.workspace(Plan::Team);
    db.subscription(team, time(5), time(29), false);
    db.limit(team, 1);
    let mut usage = model(719);
    usage.tokens.input = Some(1);
    let first_id = Uuid::now_v7();
    let first = db.transaction(|queries| {
        policy
            .charge_model_usage(queries, first_id, team, payer, &usage, time(6))
            .unwrap()
    });
    assert_eq!(first.pool.period_start, time(5));
    assert_eq!(first.pool.resets_at, time(29));
    assert_eq!(first.pool.credits_used_cents, Some(720));
    assert_eq!(first.pool.credits_left_cents, Some(80));
    assert!(!first.pool.credits_low);

    let low_id = Uuid::now_v7();
    let low = db.transaction(|queries| {
        policy
            .charge_model_usage(queries, low_id, team, payer, &model(1), time(7))
            .unwrap()
    });
    assert!(low.pool.credits_low);
    assert!(!low.pool.credits_spent);

    let last_id = Uuid::now_v7();
    let last = db.transaction(|queries| {
        policy
            .charge_model_usage(queries, last_id, team, payer, &model(230), time(8))
            .unwrap()
    });
    assert_eq!(
        last.split,
        AgentChargeSplit {
            pool_nanocents: 79_999_800_000,
            overage_nanocents: 100_000_000_000,
            absorbed_nanocents: 50_000_200_000,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(last.pool.overage_spent_cents, Some(100));
    assert!(last.pool.credits_spent);
    assert!(!db.transaction(|queries| {
        policy
            .mokly_credits_available(queries, team, payer, time(8))
            .unwrap()
    }));
    let sandbox_id = Uuid::now_v7();
    let branch = Uuid::now_v7();
    let sandbox = db.transaction(|queries| {
        policy
            .charge_sandbox_time(
                queries,
                sandbox_id,
                team,
                branch,
                time(9),
                time(9) + Duration::seconds(72_001),
            )
            .unwrap()
    });
    assert_eq!(
        sandbox.split,
        AgentChargeSplit {
            pool_seconds: 72_000,
            absorbed_nanocents: 5_000_000,
            ..AgentChargeSplit::default()
        }
    );
    assert_eq!(db.reports(), vec![(last_id, 100, time(5), time(8))]);

    let saved = agent_usage_entries::table
        .find(first_id)
        .select((
            agent_usage_entries::turn_id,
            agent_usage_entries::payer_user_id,
            agent_usage_entries::input_tokens,
            agent_usage_entries::provider_usage,
            agent_usage_entries::cost_nanocents,
        ))
        .first::<(
            Option<String>,
            Option<Uuid>,
            Option<i64>,
            Option<String>,
            i64,
        )>(&mut db.connection())
        .unwrap();
    assert_eq!(
        saved,
        (
            Some("observed-turn".into()),
            Some(payer.0),
            Some(1),
            usage.provider_usage,
            719_000_200_000
        )
    );
}

#[test]
fn zero_limit_and_unverified_price_leave_only_the_team_pool() {
    let Some(db) = Ledger::open() else { return };
    for (overage_verified, limit_usd) in [(true, 0), (false, 10)] {
        let policy = if overage_verified {
            verified_policy()
        } else {
            DatabaseEntitlements::default()
        };
        let (team, payer) = db.workspace(Plan::Team);
        db.subscription(team, time(2), time(29), false);
        if limit_usd > 0 {
            db.limit(team, limit_usd);
        }
        let id = Uuid::now_v7();
        let charge = db.transaction(|queries| {
            policy
                .charge_model_usage(queries, id, team, payer, &model(801), time(3))
                .unwrap()
        });
        assert_eq!(
            charge.split,
            AgentChargeSplit {
                pool_nanocents: 800_000_000_000,
                absorbed_nanocents: 1_000_000_000,
                ..AgentChargeSplit::default()
            }
        );
        assert_eq!(
            charge.pool.overage_limit_cents,
            Some(i64::from(limit_usd) * 100)
        );
        assert!(charge.pool.credits_spent);
    }
    assert_eq!(db.reports(), vec![]);
}

#[test]
fn the_same_trial_credit_pays_across_two_free_workspaces() {
    let Some(db) = Ledger::open() else { return };
    let policy = DatabaseEntitlements::default();
    let (first, payer) = db.workspace(Plan::Free);
    let (second, _) = db.workspace(Plan::Free);
    db.member(second, payer, Role::Member);
    let mut first_usage = model(499);
    first_usage.tokens.output = Some(1);
    let first_id = Uuid::now_v7();
    let second_id = Uuid::now_v7();
    db.transaction(|queries| {
        assert_eq!(policy.trial_credit_left(queries, payer).unwrap(), 500);
        let charged = policy
            .charge_model_usage(queries, first_id, first, payer, &first_usage, time(3))
            .unwrap();
        assert_eq!(charged.split.trial_nanocents, 499_001_000_000);
    });
    db.transaction(|queries| {
        assert_eq!(policy.trial_credit_left(queries, payer).unwrap(), 0);
        assert!(
            policy
                .mokly_credits_available(queries, second, payer, time(3))
                .unwrap()
        );
        let charged = policy
            .charge_model_usage(queries, second_id, second, payer, &model(2), time(4))
            .unwrap();
        assert_eq!(
            charged.split,
            AgentChargeSplit {
                trial_nanocents: 999_000_000,
                absorbed_nanocents: 1_001_000_000,
                ..AgentChargeSplit::default()
            }
        );
        assert_eq!(charged.pool.credits_included_cents, None);
        assert!(
            !policy
                .mokly_credits_available(queries, first, payer, time(4))
                .unwrap()
        );
    });
}

#[test]
fn reports_whole_cents_once_and_drops_the_remainder_at_renewal() {
    let Some(db) = Ledger::open() else { return };
    let policy = verified_policy();
    let (team, _) = db.workspace(Plan::Team);
    db.subscription(team, time(2), time(15), false);
    db.limit(team, 1);
    let branch = Uuid::now_v7();
    let first_id = Uuid::now_v7();
    let cent_id = Uuid::now_v7();
    let first = db.transaction(|queries| {
        policy
            .charge_sandbox_time(
                queries,
                first_id,
                team,
                branch,
                time(3),
                time(3) + Duration::seconds(72_199),
            )
            .unwrap()
    });
    assert_eq!(first.split.pool_seconds, 72_000);
    assert_eq!(first.split.overage_nanocents, 995_000_000);
    assert_eq!(db.reports(), vec![]);
    let charge = || {
        db.transaction(|queries| {
            policy
                .charge_sandbox_time(
                    queries,
                    cent_id,
                    team,
                    branch,
                    time(4),
                    time(4) + Duration::seconds(2),
                )
                .unwrap()
        })
    };
    let second = charge();
    assert_eq!(second.split.overage_nanocents, 10_000_000);
    assert_eq!(charge(), second);
    assert_eq!(db.entry_count(), 2);
    let report_id = agent_usage_entries::table
        .filter(agent_usage_entries::sandbox_interval_id.eq(cent_id))
        .select(agent_usage_entries::id)
        .first::<Uuid>(&mut db.connection())
        .unwrap();
    assert_eq!(db.reports(), vec![(report_id, 1, time(2), time(4))]);
    let remainder =
        db.transaction(|queries| queries.agent_usage_totals(team, time(2), time(15)).unwrap());
    assert_eq!(remainder.overage_remainder_nanocents, 5_000_000);
    db.subscription(team, time(15), time(29), false);
    let next_id = Uuid::now_v7();
    let next = db.transaction(|queries| {
        policy
            .charge_sandbox_time(
                queries,
                next_id,
                team,
                branch,
                time(15),
                time(15) + Duration::seconds(72_199),
            )
            .unwrap()
    });
    assert_eq!(next.pool.period_start, time(15));
    assert_eq!(next.split.overage_nanocents, 995_000_000);
    assert_eq!(db.reports(), vec![(report_id, 1, time(2), time(4))]);
}
