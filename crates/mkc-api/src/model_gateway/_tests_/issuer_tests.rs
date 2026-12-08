//! The claims, the expiry and the turn row of an issued turn token.

#![allow(clippy::unwrap_used)]

use std::sync::{Arc, Mutex};

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use chrono::DateTime;
use mkc_store_interface::agent_logins::{AgentLogin, AgentLoginKind};
use mkc_store_interface::agent_turns::{AgentTurnsMock, NewAgentTurn};
use runner_protocol::credentials::LoginKind;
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

#[test]
fn a_subscription_token_names_its_turn_and_login_and_expires_after_the_turn_cap() {
    let keys = derive_keys(&[("primary".into(), [7; 32])]).unwrap();
    let issuer = TurnIssuer::new(keys.signing, "https://api.example.test/gateway".into());
    let rows = Arc::new(Mutex::new(Vec::new()));
    let inserted = rows.clone();
    let mut queries = Unimock::new(
        AgentTurnsMock::insert_agent_turn
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, turn: &NewAgentTurn| {
                inserted.lock().unwrap().push(turn.clone());
                Ok(())
            })),
    );
    let login = AgentLogin {
        id: LOGIN,
        kind: AgentLoginKind::Subscription,
        refused: false,
    };
    let started_at = DateTime::from_timestamp(1_800_000_000, 0).unwrap();

    let credential = issuer
        .issue(&mut queries, SESSION, TURN, login, started_at)
        .unwrap();

    assert_eq!(credential.login_kind, LoginKind::Token);
    let token = credential.token.expose();
    let claims = token.split('.').nth(1).unwrap();
    let claims: Claims = serde_json::from_slice(&URL_SAFE_NO_PAD.decode(claims).unwrap()).unwrap();
    assert_eq!(claims.kid, "primary");
    assert_eq!(claims.agent, Agent::Claude);
    assert_eq!(claims.login_id, "00000000-0000-0000-0000-000000000003");
    assert_eq!(
        claims.turn_id.as_str(),
        "00000000-0000-0000-0000-000000000002"
    );
    assert_eq!(claims.exp.as_millis(), 1_800_007_800_000);
    assert_eq!(claims.github_login_id, None);
    assert_eq!(
        *rows.lock().unwrap(),
        [NewAgentTurn {
            id: TURN,
            session_id: SESSION,
            login_id: "00000000-0000-0000-0000-000000000003".into(),
            token_digest: URL_SAFE_NO_PAD.encode(Sha256::digest(token.as_bytes())),
            started_at,
            expires_at: DateTime::from_timestamp(1_800_007_800, 0).unwrap(),
        }]
    );
}
