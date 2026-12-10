//! Credit facts from the session read and list over the real usage ledger and turn rows.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_billing::agent_usage::NANOCENTS_PER_CENT;
use mkc_domain::values::Plan;
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::agent_usage::{
    AgentChargeSplit, AgentModelUsage, AgentUsageEntry, AgentUsageSource,
};
use serde_json::{Value, json};
use uuid::Uuid;

use crate::model_gateway::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, get, one, sessions};
use super::turn_stop_support::write;

fn seed_turn(
    fixture: &Fixture,
    session: &Value,
    number: u128,
    login: &str,
    started_at: DateTime<Utc>,
) -> NewAgentTurn {
    let sandbox = fixture.sandbox(id(&session["agentBranchId"])).unwrap();
    let turn = NewAgentTurn {
        id: Uuid::from_u128(number),
        session_id: id(&session["id"]),
        sandbox_id: sandbox.id,
        model: Default::default(),
        effort: Default::default(),
        stop_cause: None,
        login_id: login.into(),
        token_digest: format!("credits-test-turn-{number}"),
        started_at,
        expires_at: started_at + TimeDelta::hours(1),
        github_grant_id: None,
    };
    write(fixture, |queries| queries.insert_agent_turn(&turn));
    turn
}

fn end_turn(fixture: &Fixture, turn: &NewAgentTurn, at: DateTime<Utc>) {
    write(fixture, |queries| {
        assert!(queries.end_agent_turn(turn.id, at)?.is_some());
        Ok(())
    });
}

fn record_team_use(
    fixture: &Fixture,
    turn: &NewAgentTurn,
    starter: Reader,
    number: u128,
    pool_nanocents: i64,
    overage_nanocents: i64,
) {
    write(fixture, |queries| {
        assert!(queries.lock_agent_billing(WORKSPACE)?.is_some());
        assert!(queries.insert_agent_usage(&AgentUsageEntry {
            id: Uuid::from_u128(number),
            organization: WORKSPACE,
            occurred_at: now(),
            source: AgentUsageSource::Model(AgentModelUsage {
                turn_id: &turn.id.to_string(),
                login_id: &turn.login_id,
                payer: starter.id(),
                model: None,
                input_tokens: None,
                output_tokens: None,
                cache_read_tokens: None,
                cache_write_tokens: None,
                cache_write_1h_tokens: None,
                provider_usage: None,
                partial: false,
            }),
            cost_nanocents: pool_nanocents + overage_nanocents,
            split: AgentChargeSplit {
                pool_nanocents,
                overage_nanocents,
                ..Default::default()
            },
        })?);
        Ok(())
    });
}

async fn assert_credits(
    fixture: &Fixture,
    reader: Reader,
    session: &Value,
    expected: Option<Value>,
) {
    let read = fixture
        .response(get(Some(reader), &one(PROJECT, session)), 200)
        .await;
    assert_eq!(
        read.get("credits"),
        expected.as_ref(),
        "session read for {}",
        reader.name()
    );
    let list = format!(
        "{}?branch={}",
        sessions(PROJECT),
        session["branch"].as_str().unwrap()
    );
    let page = fixture.response(get(Some(reader), &list), 200).await;
    let row = page["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["id"] == session["id"])
        .unwrap();
    assert_eq!(
        row.get("credits"),
        expected.as_ref(),
        "session list for {}",
        reader.name()
    );
}

#[tokio::test]
async fn team_starter_reads_pool_low_pool_and_overage() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    write(&fixture, |queries| {
        let mut workspace = queries.organization(WORKSPACE)?.unwrap();
        workspace.plan = Plan::Team;
        queries.save_organization(&workspace)?;
        queries.set_agent_overage_limit(WORKSPACE, 17)
    });
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    let turn = seed_turn(&fixture, &session, 901, MOKLY_CLAUDE_LOGIN_ID, now());
    assert_credits(
        &fixture,
        starter,
        &session,
        Some(json!({
            "kind": "pool", "leftCents": 4000, "resetsAt": "2027-01-01T00:00:00Z", "low": false,
        })),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 801, 3_785_250_000_000, 0);
    assert_credits(
        &fixture,
        starter,
        &session,
        Some(json!({
            "kind": "pool", "leftCents": 214, "resetsAt": "2027-01-01T00:00:00Z", "low": true,
        })),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 802, 214_500_000_000, 0);
    assert_credits(
        &fixture,
        starter,
        &session,
        Some(json!({
            "kind": "overage", "spentCents": 0, "limitCents": 1700,
        })),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 803, 250_000_000, 7_125_000_000);
    assert_credits(
        &fixture,
        starter,
        &session,
        Some(json!({
            "kind": "overage", "spentCents": 8, "limitCents": 1700,
        })),
    )
    .await;
}

#[tokio::test]
async fn other_readers_do_not_get_the_starters_credits() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let member = fixture.start(Reader::Member).await;
    assert_eq!(member.get("credits"), None);
    seed_turn(&fixture, &member, 901, MOKLY_CLAUDE_LOGIN_ID, now());
    let owner = fixture
        .add_session(Reader::Owner, &member, "Another task")
        .await;
    assert_eq!(owner.get("credits"), None);
    seed_turn(&fixture, &owner, 902, MOKLY_CLAUDE_LOGIN_ID, now());

    for reader in [Reader::Owner, Reader::Reviewer] {
        assert_credits(&fixture, reader, &member, None).await;
    }
    assert_credits(
        &fixture,
        Reader::Owner,
        &owner,
        Some(json!({
            "kind": "trial", "leftCents": 500,
        })),
    )
    .await;
}

#[tokio::test]
async fn newest_turn_login_controls_credits_after_a_turn_ends() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    assert_credits(&fixture, starter, &session, None).await;
    let first = now() - TimeDelta::minutes(2);
    let second = now() - TimeDelta::minutes(1);
    let trial = Some(json!({"kind": "trial", "leftCents": 500}));

    let mokly = seed_turn(&fixture, &session, 903, MOKLY_CLAUDE_LOGIN_ID, first);
    end_turn(&fixture, &mokly, second);
    assert_credits(&fixture, starter, &session, trial.clone()).await;

    let own = seed_turn(&fixture, &session, 901, "personal-login", second);
    assert_credits(&fixture, starter, &session, None).await;
    end_turn(&fixture, &own, now());
    let mokly = seed_turn(&fixture, &session, 902, MOKLY_CLAUDE_LOGIN_ID, second);
    end_turn(&fixture, &mokly, now());
    assert_credits(&fixture, starter, &session, trial).await;
}

#[tokio::test]
async fn free_starter_reads_their_rounded_trial_credit() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::DirectMember;
    let session = fixture.start(starter).await;
    seed_turn(&fixture, &session, 901, MOKLY_CLAUDE_LOGIN_ID, now());
    write(&fixture, |queries| {
        queries.lock_trial_credit(starter.id())?;
        queries.set_trial_credit_spent(starter.id(), 112_750_000_000)?;
        queries.lock_trial_credit(Reader::Owner.id())?;
        queries.set_trial_credit_spent(Reader::Owner.id(), 420 * NANOCENTS_PER_CENT)
    });
    assert_credits(
        &fixture,
        starter,
        &session,
        Some(json!({
            "kind": "trial", "leftCents": 387,
        })),
    )
    .await;
}
