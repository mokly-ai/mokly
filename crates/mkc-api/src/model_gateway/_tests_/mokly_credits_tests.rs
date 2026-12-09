//! Turns on Mokly credits over Postgres: the Mokly key at the provider, the
//! charge of each answer, the refusal of spent credits on the model route and
//! the Git credential route, and the alert line of a refused key.

#![allow(clippy::unwrap_used)]

use axum::body::to_bytes;
use axum::http::StatusCode;
use axum::response::Response;
use chrono::{TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::schema::agent_logins::agent_logins;
use mkc_db::schema::agent_usage::agent_usage_entries;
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
use super::credential_support::{FakeGitHub, SCOPE, scoped};
use super::grants::{answer, git_request, keep_grant, tokens};
use super::support::{
    MOKLY_KEY, assert_invalid_turn, connect, gateway_fixture, local_provider, model_request,
    revoke_request, start_turn, start_turn_by,
};
use super::upstream::{Recorded, Upstream};

/// A Claude answer of 1 000 input and 500 output tokens.
const ANSWER: &str = r#"{"id":"answer","model":"claude-sonnet-5-5","usage":{"input_tokens":1000,"output_tokens":500}}"#;
/// The list price of `ANSWER` in nanocents. Claude Sonnet 5.5 costs 2 US
/// dollars a million input tokens and 10 a million output tokens:
/// 1 000 × 200 000 + 500 × 1 000 000 = 700 000 000, which is 0.7 cents.
const ANSWER_COST: i64 = 700_000_000;
/// The 5 US dollars of a new account's trial credit, in nanocents.
const TRIAL_CREDIT: i64 = 500_000_000_000;
/// The personal key of the workspace owner.
const OWN_KEY: &str = "provider-key";

/// One entry of the usage ledger: its workspace, turn, login, payer, model,
/// input and output tokens, and cost.
type Charge = (
    Uuid,
    Option<String>,
    Option<String>,
    Option<Uuid>,
    Option<String>,
    Option<i64>,
    Option<i64>,
    i64,
);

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

/// Spent credits refuse their turn on the model route and the Git credential
/// route, with no scoped call, while a turn on credits that are left and a
/// turn on a personal login go on. Once its credits are back, the same turn
/// gets its scoped token.
#[tokio::test]
async fn spent_mokly_credits_refuse_their_turn_and_leave_a_personal_login_going() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let github = FakeGitHub::new(scoped);
    let gateway = local_provider(&fixture, &upstream.origin, Some(github.clone()));
    let personal = connect(&fixture, &own_key()).await;
    set_trial_credit_spent(&fixture, Reader::Owner, TRIAL_CREDIT);
    keep_fresh_grant(&fixture, Reader::Owner, "ghu_owner");
    keep_fresh_grant(&fixture, Reader::Admin, "ghu_admin");
    let issuer = gateway.issuer.as_ref();
    let (_, spent) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);
    let (_, left) = start_turn_by(&fixture, issuer, Reader::Admin, TurnLogin::MoklyCredits);
    let (_, own) = start_turn(&fixture, issuer, personal);

    assert_invalid_turn(git_credential(&gateway, &spent).await).await;
    assert_eq!(
        answer(git_credential(&gateway, &left).await).await,
        (
            StatusCode::OK,
            Some("no-store".into()),
            json!({"token": "ghs_scoped_1"})
        )
    );
    let refused = gateway.router().oneshot(model_request(&spent)).await;
    assert_invalid_turn(refused.unwrap()).await;
    for credential in [&left, &own] {
        let response = gateway.router().oneshot(model_request(credential)).await;
        let response = response.unwrap();
        assert_eq!(response.status(), StatusCode::OK);
        to_bytes(response.into_body(), 1024).await.unwrap();
    }
    set_trial_credit_spent(&fixture, Reader::Owner, 0);
    let funded = answer(git_credential(&gateway, &spent).await).await;
    gateway.gateway.finish().await;

    assert_eq!(upstream.finish(), [recorded(MOKLY_KEY), recorded(OWN_KEY)]);
    assert_eq!(
        funded,
        (
            StatusCode::OK,
            Some("no-store".into()),
            json!({"token": "ghs_scoped_2"})
        ),
        "the spent turn once its credits are back"
    );
    assert_eq!(
        github.scoped_calls(),
        [
            ("ghu_admin".to_owned(), SCOPE),
            ("ghu_owner".to_owned(), SCOPE)
        ],
        "no scoped call while the credits are spent"
    );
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
        body: "{}".into(),
        authorization: None,
        api_key: Some(key.into()),
        beta: Some("claude-code-20250219".into()),
        user_agent: Some("claude-cli/1".into()),
    }
}

fn charges(fixture: &Fixture) -> Vec<Charge> {
    agent_usage_entries::table
        .select((
            agent_usage_entries::organization_id,
            agent_usage_entries::turn_id,
            agent_usage_entries::login_id,
            agent_usage_entries::payer_user_id,
            agent_usage_entries::model,
            agent_usage_entries::input_tokens,
            agent_usage_entries::output_tokens,
            agent_usage_entries::cost_nanocents,
        ))
        .load(&mut fixture.connection())
        .unwrap()
}

fn trial_spent(fixture: &Fixture, reader: Reader) -> i64 {
    let mut spent = None;
    fixture
        .store
        .read(&mut Callback(&mut |queries| {
            spent = Some(queries.trial_credit_spent(reader.id())?);
            Ok(())
        }))
        .unwrap();
    spent.unwrap()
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

fn end_turn(fixture: &Fixture, turn: Uuid) {
    let mut end = |queries: &mut dyn Queries| queries.end_agent_turn(turn, Utc::now());
    fixture.store.transaction(&mut Callback(&mut end)).unwrap();
}

/// Record `spent` nanocents of the trial credit of `reader` as spent.
fn set_trial_credit_spent(fixture: &Fixture, reader: Reader, spent: i64) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.lock_trial_credit(reader.id())?;
            queries.set_trial_credit_spent(reader.id(), spent)
        }))
        .unwrap();
}

fn refused_logins(fixture: &Fixture) -> i64 {
    agent_logins::table
        .filter(agent_logins::refusal.is_not_null())
        .count()
        .get_result(&mut fixture.connection())
        .unwrap()
}
