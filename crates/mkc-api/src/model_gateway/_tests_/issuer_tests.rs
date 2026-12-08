//! The claims, the expiry and the turn row of an issued turn token.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::DateTime;
use mkc_domain::ids::UserId;
use mkc_store_interface::agent_logins::{AgentLogin, AgentLoginKind};
use mkc_store_interface::agent_turns::{AgentTurnsMock, NewAgentTurn};
use mkc_store_interface::github_token::GitHubTokensMock;
use runner_protocol::credentials::{LoginKind, TurnCredential};
use runner_protocol::turns::Agent;
use runner_sidecar::token::Claims;
use sha2::{Digest, Sha256};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::model_gateway::issuer::{TurnCredentialIssuer, TurnIssuer};
use crate::model_gateway::keys::derive_keys;

const SESSION: Uuid = Uuid::from_u128(4);
const TURN: Uuid = Uuid::from_u128(2);
const LOGIN: Uuid = Uuid::from_u128(3);
const STARTER: UserId = UserId(Uuid::from_u128(5));
const GRANT: Uuid = Uuid::from_u128(6);
const GIT_ROUTE: &str = "https://api.example.test/gateway/v1/git/credential";

fn issuer() -> TurnIssuer {
    let keys = derive_keys(&[("primary".into(), [7; 32])]).unwrap();
    TurnIssuer::new(
        keys.signing,
        "https://api.example.test/gateway".into(),
        GIT_ROUTE.into(),
    )
}

fn subscription() -> AgentLogin {
    AgentLogin {
        id: LOGIN,
        kind: AgentLoginKind::Subscription,
        refused: false,
    }
}

fn claims(credential: &TurnCredential) -> Claims {
    let claims = credential.token.expose().split('.').nth(1).unwrap();
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(claims).unwrap()).unwrap()
}

#[test]
fn a_subscription_token_names_its_turn_and_login_and_expires_after_the_turn_cap() {
    let rows = Arc::new(Mutex::new(Vec::new()));
    let inserted = rows.clone();
    let mut queries = Unimock::new((
        AgentTurnsMock::insert_agent_turn
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, turn: &NewAgentTurn| {
                inserted.lock().unwrap().push(turn.clone());
                Ok(())
            })),
        GitHubTokensMock::usable_github_token
            .some_call(matching!(&STARTER))
            .returns(Ok(None)),
    ));
    let started_at = DateTime::from_timestamp(1_800_000_000, 0).unwrap();

    let credential = issuer()
        .issue(
            &mut queries,
            SESSION,
            TURN,
            STARTER,
            subscription(),
            started_at,
        )
        .unwrap();

    assert_eq!(credential.login_kind, LoginKind::Token);
    let claims = claims(&credential);
    assert_eq!(claims.kid, "primary");
    assert_eq!(claims.agent, Agent::Claude);
    assert_eq!(claims.login_id, "00000000-0000-0000-0000-000000000003");
    assert_eq!(
        claims.turn_id.as_str(),
        "00000000-0000-0000-0000-000000000002"
    );
    assert_eq!(claims.exp.as_millis(), 1_800_007_800_000);
    assert_eq!(claims.github_login_id, None);
    assert_eq!(credential.git_credential_url, None);
    let token = credential.token.expose();
    assert_eq!(
        *rows.lock().unwrap(),
        [NewAgentTurn {
            id: TURN,
            session_id: SESSION,
            login_id: "00000000-0000-0000-0000-000000000003".into(),
            token_digest: URL_SAFE_NO_PAD.encode(Sha256::digest(token.as_bytes())),
            started_at,
            expires_at: DateTime::from_timestamp(1_800_007_800, 0).unwrap(),
            github_grant_id: None,
        }]
    );
}

#[test]
fn a_starter_with_a_usable_grant_gets_the_git_route_and_a_turn_row_that_names_the_grant() {
    let rows = Arc::new(Mutex::new(Vec::new()));
    let inserted = rows.clone();
    let mut queries = Unimock::new((
        AgentTurnsMock::insert_agent_turn
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, turn: &NewAgentTurn| {
                inserted.lock().unwrap().push(turn.github_grant_id);
                Ok(())
            })),
        GitHubTokensMock::usable_github_token
            .some_call(matching!(&STARTER))
            .returns(Ok(Some(GRANT))),
    ));
    let started_at = DateTime::from_timestamp(1_800_000_000, 0).unwrap();

    let credential = issuer()
        .issue(
            &mut queries,
            SESSION,
            TURN,
            STARTER,
            subscription(),
            started_at,
        )
        .unwrap();

    assert_eq!(
        claims(&credential).github_login_id,
        None,
        "the token names no GitHub login"
    );
    assert_eq!(credential.git_credential_url.as_deref(), Some(GIT_ROUTE));
    assert_eq!(
        *rows.lock().unwrap(),
        [Some(GRANT)],
        "the turn's row names the grant"
    );
}
