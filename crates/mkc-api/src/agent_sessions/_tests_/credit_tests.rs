//! Credit facts from session reads over the real usage ledger and turn rows.

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_billing::agent_usage::NANOCENTS_PER_CENT;
use mkc_db::schema::agent_turns::agent_turns;
use mkc_domain::values::Plan;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::model_gateway::mokly_keys::MOKLY_CLAUDE_LOGIN_ID;

use super::credit_support::{
    assert_credits, end_turn, record_refused_start, record_team_use, seed_turn,
};
use super::fixture_records::{id, now};
use super::seed::WORKSPACE;
use super::support::{Fixture, PROJECT, Reader, one, post};
use super::turn_routes_tests::{add_login, keys};
use super::turn_stop_support::write;

#[tokio::test]
async fn team_starter_reads_pool_until_exact_exhaustion_then_spent() {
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
        json!({
            "kind": "pool", "leftCents": 4000, "resetsAt": "2027-01-01T00:00:00Z", "low": false,
        }),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 801, 3_785_250_000_000);
    assert_credits(
        &fixture,
        starter,
        &session,
        json!({
            "kind": "pool", "leftCents": 214, "resetsAt": "2027-01-01T00:00:00Z", "low": true,
        }),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 802, 214_500_000_000);
    assert_credits(
        &fixture,
        starter,
        &session,
        json!({
            "kind": "pool", "leftCents": 0, "resetsAt": "2027-01-01T00:00:00Z", "low": true,
        }),
    )
    .await;

    record_team_use(&fixture, &turn, starter, 803, 250_000_000);
    assert_credits(
        &fixture,
        starter,
        &session,
        json!({
            "kind": "spent", "resetsAt": "2027-01-01T00:00:00Z", "spentCents": 0, "limitCents": 1700,
        }),
    )
    .await;
}

#[tokio::test]
async fn other_readers_do_not_get_the_starters_credits() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let member = fixture.start(Reader::Member).await;
    assert_eq!(member.get("credits"), Some(&Value::Null));
    seed_turn(&fixture, &member, 901, MOKLY_CLAUDE_LOGIN_ID, now());
    let owner = fixture
        .add_session(Reader::Owner, &member, "Another task")
        .await;
    assert_eq!(owner.get("credits"), Some(&Value::Null));
    seed_turn(&fixture, &owner, 902, MOKLY_CLAUDE_LOGIN_ID, now());

    for reader in [Reader::Owner, Reader::Reviewer] {
        assert_credits(&fixture, reader, &member, Value::Null).await;
    }
    assert_credits(
        &fixture,
        Reader::Owner,
        &owner,
        json!({"kind": "trial", "leftCents": 500}),
    )
    .await;
}

#[tokio::test]
async fn an_immediate_mokly_turn_shows_credits_on_read_but_not_on_session_start() {
    let fixture = Fixture::new().expect("credit tests require Postgres");
    let starter = Reader::Member;
    let first = fixture.start(starter).await;
    fixture.finish_sandbox_starts();
    let added = fixture.add_session(starter, &first, "Fix the title").await;

    assert_eq!(added["activity"], "running");
    assert_eq!(added.get("credits"), Some(&Value::Null), "session start");
    assert_credits(
        &fixture,
        starter,
        &added,
        json!({"kind": "trial", "leftCents": 500}),
    )
    .await;
}

#[tokio::test]
async fn newest_stored_turn_controls_credits_after_a_turn_ends_or_a_start_fails() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    assert_credits(&fixture, starter, &session, Value::Null).await;
    let first = now() - TimeDelta::minutes(2);
    let second = now() - TimeDelta::minutes(1);
    let trial = json!({"kind": "trial", "leftCents": 500});

    let mokly = seed_turn(&fixture, &session, 903, MOKLY_CLAUDE_LOGIN_ID, first);
    end_turn(&fixture, &mokly, second);
    assert_credits(&fixture, starter, &session, trial.clone()).await;

    record_refused_start(&fixture, &session, second);
    assert_credits(&fixture, starter, &session, trial.clone()).await;

    let own = seed_turn(&fixture, &session, 902, "personal-login", second);
    assert_credits(&fixture, starter, &session, Value::Null).await;
    end_turn(&fixture, &own, now());
    let mokly = seed_turn(&fixture, &session, 901, MOKLY_CLAUDE_LOGIN_ID, second);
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
        json!({"kind": "trial", "leftCents": 387}),
    )
    .await;
}

#[tokio::test]
async fn a_sent_turn_starts_after_a_later_stamped_ended_mokly_turn() {
    let fixture = keys().expect("turn route tests require Postgres");
    add_login(&fixture).await;
    let starter = Reader::Member;
    let session = fixture.start(starter).await;
    fixture.finish_sandbox_starts();
    fixture.discard_waiting_message(&session);
    let ahead = now() + TimeDelta::minutes(1);
    let mokly = seed_turn(&fixture, &session, 901, MOKLY_CLAUDE_LOGIN_ID, ahead);
    end_turn(&fixture, &mokly, ahead);
    assert_credits(
        &fixture,
        starter,
        &session,
        json!({"kind": "trial", "leftCents": 500}),
    )
    .await;

    fixture
        .response(
            post(
                starter,
                &format!("{}/messages", one(PROJECT, &session)),
                json!({"body": "Use the workspace login"}),
            ),
            201,
        )
        .await;
    assert_credits(&fixture, starter, &session, Value::Null).await;
    let (login, started, expires): (String, DateTime<Utc>, DateTime<Utc>) = agent_turns::table
        .filter(agent_turns::session_id.eq(id(&session["id"])))
        .filter(agent_turns::ended_at.is_null())
        .select((
            agent_turns::login_id,
            agent_turns::started_at,
            agent_turns::expires_at,
        ))
        .first(&mut fixture.connection())
        .unwrap();
    assert!(
        Uuid::parse_str(&login).is_ok(),
        "expected the workspace login ID"
    );
    assert_eq!(
        started,
        "2026-12-03T12:00:00Z".parse::<DateTime<Utc>>().unwrap()
    );
    assert_eq!(
        expires,
        "2026-12-03T14:10:00Z".parse::<DateTime<Utc>>().unwrap()
    );
}
