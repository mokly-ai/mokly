//! Holds of Mokly credits through the gateway over Postgres: a request that
//! waits while its payer's other requests hold each credit that is left, a
//! failed answer that ends its hold, an answer that is charged after its
//! project or its workspace was deleted, and a request whose body does not
//! bound its cost.

#![allow(clippy::unwrap_used)]

use axum::body::{Body, to_bytes};
use axum::http::StatusCode;
use mkc_store_interface::agent_logins::TurnLogin;
use mkc_store_interface::store::Callback;
use mokly_test_support::capture::Trace;
use tokio::runtime::Builder;
use tower::ServiceExt;
use tracing::Level;

use crate::agent_sessions::tests::seed::WORKSPACE;
use crate::agent_sessions::tests::support::{Fixture, PROJECT, Reader};

use super::capture::fields;
use super::credits::{
    ANSWER, ANSWER_COST, TRIAL_CREDIT, charges, holds, spend_trial_credit, trial_spent,
};
use super::support::{
    assert_refusal, gateway_fixture, local_provider, model_request, start_turn_by,
};
use super::upstream::Upstream;

/// The last cent of a trial credit, in nanocents.
const LAST_CENT: i64 = 1_000_000_000;

#[tokio::test]
async fn a_request_waits_while_its_payers_other_requests_hold_each_credit_that_is_left() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let gateway = local_provider(&fixture, &upstream.origin, None);
    spend_trial_credit(&fixture, Reader::Owner, TRIAL_CREDIT - LAST_CENT);
    let issuer = gateway.issuer.as_ref();
    let (_, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);

    let first = gateway.router().oneshot(model_request(&credits)).await;
    let waiting = gateway.router().oneshot(model_request(&credits)).await;
    let first = first.unwrap();
    assert_eq!(first.status(), StatusCode::OK);
    assert_refusal(
        waiting.unwrap(),
        StatusCode::TOO_MANY_REQUESTS,
        "request_busy",
    )
    .await;
    to_bytes(first.into_body(), 1024).await.unwrap();
    gateway.gateway.finish().await;
    let replica = local_provider(&fixture, &upstream.origin, None);
    let next = replica.router().oneshot(model_request(&credits)).await;
    let next = next.unwrap();
    assert_eq!(next.status(), StatusCode::OK);
    to_bytes(next.into_body(), 1024).await.unwrap();
    replica.gateway.finish().await;

    // The first request started while one cent was left, and its hold of
    // its whole largest cost kept the second one waiting. Its answer cost 0.7
    // cents. The next request started while 0.3 cents were left, and its
    // answer ran past them by 0.4 cents: less than the largest cost of one
    // request.
    assert_eq!(upstream.finish().len(), 2);
    assert_eq!(charges(&fixture).len(), 2);
    assert_eq!(trial_spent(&fixture, Reader::Owner), TRIAL_CREDIT);
    assert_eq!(holds(&fixture), 0);
}

#[tokio::test]
async fn a_failed_answer_ends_its_hold_and_charges_nothing() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::start(500);
    let gateway = local_provider(&fixture, &upstream.origin, None);
    let issuer = gateway.issuer.as_ref();
    let (_, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);

    let failed = gateway.router().oneshot(model_request(&credits)).await;
    let failed = failed.unwrap();
    assert_eq!(failed.status(), StatusCode::INTERNAL_SERVER_ERROR);
    to_bytes(failed.into_body(), 1024).await.unwrap();
    gateway.gateway.finish().await;

    assert_eq!(upstream.finish().len(), 1);
    assert_eq!(holds(&fixture), 0);
    assert_eq!(charges(&fixture), []);
}

#[tokio::test]
async fn an_answer_that_ends_after_its_project_was_deleted_is_charged_to_its_payer() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let gateway = local_provider(&fixture, &upstream.origin, None);
    let issuer = gateway.issuer.as_ref();
    let (turn, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);

    let answer = gateway.router().oneshot(model_request(&credits)).await;
    let answer = answer.unwrap();
    assert_eq!(answer.status(), StatusCode::OK);
    delete_project(&fixture);
    to_bytes(answer.into_body(), 1024).await.unwrap();
    gateway.gateway.finish().await;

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
    assert_eq!(holds(&fixture), 0);
}

#[tokio::test]
async fn an_answer_that_ends_after_its_workspace_was_deleted_spends_its_payers_trial_credit() {
    let Some(fixture) = gateway_fixture() else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let gateway = local_provider(&fixture, &upstream.origin, None);
    let issuer = gateway.issuer.as_ref();
    let (_, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);

    let answer = gateway.router().oneshot(model_request(&credits)).await;
    let answer = answer.unwrap();
    assert_eq!(answer.status(), StatusCode::OK);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.delete_organization(WORKSPACE)
        }))
        .unwrap();
    to_bytes(answer.into_body(), 1024).await.unwrap();
    gateway.gateway.finish().await;

    // The delete removed the turn and the ledger of the workspace, but the
    // hold names the payer, so the answer still spends the trial credit.
    assert_eq!(charges(&fixture), []);
    assert_eq!(trial_spent(&fixture, Reader::Owner), ANSWER_COST);
    assert_eq!(holds(&fixture), 0);
}

#[test]
fn a_request_whose_body_does_not_bound_its_cost_is_refused_with_a_fixed_line() {
    let runtime = Builder::new_current_thread().enable_all().build().unwrap();
    let Some(fixture) = runtime.block_on(async { gateway_fixture() }) else {
        return;
    };
    let upstream = Upstream::answering(200, ANSWER);
    let gateway = runtime.block_on(async { local_provider(&fixture, &upstream.origin, None) });
    let issuer = gateway.issuer.as_ref();
    let (_, credits) = start_turn_by(&fixture, issuer, Reader::Owner, TurnLogin::MoklyCredits);
    let searching = r#"{"model":"claude-sonnet-5-5","max_tokens":10,"messages":[],"tools":[{"type":"web_search_20250305","name":"web_search"}]}"#;
    let request = model_request(&credits).map(|_| Body::from(searching));
    let trace = Trace::default();

    trace.in_scope(|| {
        runtime.block_on(async {
            let refused = gateway.router().oneshot(request).await.unwrap();
            assert_refusal(refused, StatusCode::FORBIDDEN, "request_refused").await;
            gateway.gateway.finish().await;
        });
    });

    let warnings: Vec<_> = trace
        .events()
        .into_iter()
        .filter(|event| event.level == Level::WARN)
        .map(|event| event.fields)
        .collect();
    assert_eq!(
        warnings,
        [fields(&[
            ("message", "mokly credits request refused"),
            ("cause", r#""provider tool""#),
        ])]
    );
    assert_eq!(upstream.finish(), []);
    assert_eq!(holds(&fixture), 0);
}

fn delete_project(fixture: &Fixture) {
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.delete_project(PROJECT)
        }))
        .unwrap();
}
