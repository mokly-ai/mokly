//! Turns on Mokly credits over Postgres: the Mokly key at the provider, the
//! charge of each answer, the refusal and the stop of spent credits on the
//! model route, the Git credential route that still answers a spent turn, and
//! the alert line of a refused key.

#![allow(clippy::unwrap_used)]

use axum::body::to_bytes;
use axum::http::StatusCode;
use axum::response::Response;
use chrono::{TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_db::schema::agent_turns::agent_turns;
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::store::{Callback, Queries};
use mokly_test_support::capture::Trace;
use runner_protocol::credentials::TurnCredential;
use serde_json::{Value, json};
use tokio::runtime::Builder;
use tower::ServiceExt;
use uuid::Uuid;

use crate::agent_sessions::tests::seed::WORKSPACE;
use crate::agent_sessions::tests::support::{Fixture, Reader};
use crate::model_gateway::composition::ModelGateway;

use super::capture::{error_events, fields, logged};
use super::credential_support::{FakeGitHub, scoped};
use super::credits::{ANSWER, ANSWER_COST, TRIAL_CREDIT, charges, spend_trial_credit, trial_spent};
use super::grants::{answer, git_request, keep_grant, tokens};
use super::support::{
    MODEL_BODY, MOKLY_KEY, assert_refusal, connect, gateway_fixture, local_provider, model_request,
    revoke_request, start_turn, start_turn_by,
};
use super::upstream::{Recorded, Upstream};

/// The personal key of the workspace owner.
const OWN_KEY: &str = "provider-key";

/// The Mokly turn's answer ends after its token was revoked and its turn
/// ended, and the answer is still charged.
#[tokio::test]
async fn a_turn_on_mokly_credits_reaches_the_provider_with_the_mokly_key_and_charges_its_starter() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let gateway = local_provider(&fixture, &upstream.origin, None);
    let personal = connect(&fixture, &own_key()).await;
    let issuer = gateway.issuer.as_ref();
    let (turn, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);
    let (_, own) = start_turn(&fixture, issuer, personal);

    let answer = gateway.router().oneshot(model_request(&credits)).await;
    let answer = answer.unwrap();
    assert_eq!(answer.status(), StatusCode::OK);
    let revoked = gateway.router().oneshot(revoke_request(&credits)).await;
    assert_eq!(revoked.unwrap().status(), StatusCode::NO_CONTENT);
    end_turn(&fixture, turn);
    to_bytes(answer.into_body(), 1024).await.unwrap();
    let response = gateway.router().oneshot(model_request(&own)).await;
    let response = response.unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    to_bytes(response.into_body(), 1024).await.unwrap();
    gateway.gateway.finish().await;

    assert_eq!(upstream.finish(), [recorded(MOKLY_KEY), recorded(OWN_KEY)]);
    assert_eq!(
        charges(&fixture),
        [(
            WORKSPACE.0,
            Some(turn.to_string()),
            Some("mokly-claude".into()),
            Some(Reader::Owner.id().0),
            Some("claude-sonnet-5-5".into()),
            Some(1_000),
            Some(500),
            ANSWER_COST,
        )]
    );
    assert_eq!(trial_spent(&fixture, Reader::Owner), ANSWER_COST);
}

/// Spent credits refuse their turn's model request and stop the turn there,
/// while a turn on credits that are left and a turn on a personal login go
/// on. A GitHub token spends no Mokly credits, so the spent turn's Git
/// request before that stop gets its scoped token and stops nothing.
#[tokio::test]
async fn spent_mokly_credits_stop_their_turn_at_its_model_request_and_still_answer_its_git_request()
{
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let github = FakeGitHub::new(scoped);
    let gateway = local_provider(&fixture, &upstream.origin, Some(github));
    let personal = connect(&fixture, &own_key()).await;
    spend_trial_credit(&fixture, Reader::Owner, TRIAL_CREDIT);
    keep_fresh_grant(&fixture, Reader::Owner, "ghu_owner");
    let issuer = gateway.issuer.as_ref();
    let (spent_turn, spent) =
        start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);
    let (_, left) = start_turn_by(&fixture, issuer, Reader::Admin, TurnLogin::MoklyCredits);
    let (_, own) = start_turn(&fixture, issuer, personal);

    let git = answer(git_credential(&gateway, &spent).await).await;
    let after_git = stop(&fixture, spent_turn);
    let refused = gateway.router().oneshot(model_request(&spent)).await;
    assert_refusal(refused.unwrap(), StatusCode::FORBIDDEN, "request_refused").await;
    for credential in [&left, &own] {
        let response = gateway.router().oneshot(model_request(credential)).await;
        let response = response.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        to_bytes(response.into_body(), 1024).await.unwrap();
    }
    gateway.gateway.finish().await;

    assert_eq!(
        git,
        (
            StatusCode::OK,
            Some("no-store".into()),
            json!({"token": "ghs_scoped_1"})
        ),
        "the spent turn's Git request"
    );
    assert_eq!(
        after_git,
        (None, Vec::new()),
        "the turn after its Git request"
    );
    assert_eq!(
        stop(&fixture, spent_turn),
        (Some("credits".into()), vec![format!("stop-{spent_turn}")]),
        "the turn after its model request"
    );
    assert_eq!(upstream.finish(), [recorded(MOKLY_KEY), recorded(OWN_KEY)]);
}

#[test]
fn a_refused_mokly_key_logs_the_alert_line_and_marks_no_login() {
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let Some(fixture) = runtime.block_on(async { gateway_fixture() }) else {
        return;
    };
    let upstream = Upstream::start(401);
    let gateway = runtime.block_on(async { local_provider(&fixture, &upstream.origin, None) });
    let credential = runtime.block_on(async {
        connect(&fixture, &own_key()).await;
        let issuer = gateway.issuer.as_ref();
        start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits).1
    });
    let trace = Trace::default();

    let status = trace.in_scope(|| {
        runtime.block_on(async {
            let response = gateway.router().oneshot(model_request(&credential)).await;
            gateway.gateway.finish().await;
            response.unwrap().status()
        })
    });

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(
        error_events(&trace),
        [fields(&[
            ("message", "mokly key refused"),
            ("refusal", r#""unauthorized""#),
        ])]
    );
    assert!(!logged(&trace, MOKLY_KEY), "the Mokly key was logged");
    assert_eq!(refused_logins(&fixture), 0);
    assert_eq!(upstream.finish(), [recorded(MOKLY_KEY)]);
}

/// The owner's personal login: an Anthropic API key.
fn own_key() -> Value {
    json!({"kind": "api-key", "apiKey": OWN_KEY})
}

/// A model request of the fixture that reached the local provider with `key`.
fn recorded(key: &str) -> Recorded {
    Recorded {
        path: "/v1/messages".into(),
        body: MODEL_BODY.into(),
        authorization: None,
        api_key: Some(key.into()),
        beta: Some("claude-code-20250219".into()),
        user_agent: Some("claude-cli/1".into()),
    }
}

/// Keep a grant of `reader` whose token `access` stays fresh for 8 hours.
fn keep_fresh_grant(fixture: &Fixture, reader: Reader, access: &str) {
    let fresh = tokens(access, "ghr_fresh", Utc::now() + TimeDelta::hours(8));
    keep_grant(fixture, reader, &fresh, Utc::now());
}

/// The answer of the Git credential route to the turn of `credential`.
async fn git_credential(gateway: &ModelGateway, credential: &TurnCredential) -> Response {
    let url = credential.git_credential_url.as_deref().unwrap();
    let request = git_request(url, credential);
    gateway.router().oneshot(request).await.unwrap()
}

/// The stop cause of `turn`, and the IDs of the commands that wait for its
/// sandbox, in queue order.
fn stop(fixture: &Fixture, turn: Uuid) -> (Option<String>, Vec<String>) {
    let (sandbox, cause) = agent_turns::table
        .find(turn)
        .select((agent_turns::sandbox_id, agent_turns::stop_cause))
        .first::<(Uuid, Option<String>)>(&mut fixture.connection())
        .unwrap();
    let mut waiting = Vec::new();
    fixture
        .store
        .read(&mut Callback(&mut |queries| {
            waiting = queries.waiting_agent_runner_commands(sandbox)?;
            Ok(())
        }))
        .unwrap();
    let commands = waiting.into_iter().map(|command| command.command_id);
    (cause, commands.collect())
}

fn end_turn(fixture: &Fixture, turn: Uuid) {
    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(turn, Utc::now()).map(|_| ());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();
}

fn refused_logins(fixture: &Fixture) -> i64 {
    agent_logins::table
        .filter(agent_logins::refusal.is_not_null())
        .count()
        .get_result(&mut fixture.connection())
        .unwrap()
}
