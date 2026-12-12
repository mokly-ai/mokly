//! Requests and mock services for dispatcher policy tests.

#![allow(clippy::unwrap_used)]

use std::collections::HashMap;
use std::sync::Arc;

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::hash;
use mkc_auth::service::{Authenticator, SessionIdentity};
use mkc_domain::ids::UserId;
use mkc_store_interface::session::Session;
use mkc_store_interface::user::User;
use unimock::Unimock;
use uuid::Uuid;

use crate::contract::route_fixture::routes;
use crate::dispatch::{ApiDispatcher, Request, WebhookHeaders};
use crate::github::service::GitHubIntegration;
use crate::operation::Operation;
use crate::request_headers::InvalidBearer;
use crate::views::oauth::OAuthDiscovery;

use super::APP_ORIGIN;

/// Build a dispatcher with the authentication and optional GitHub mocks.
pub(super) fn dispatcher(
    auth: Arc<dyn Authenticator>,
    github: Option<Arc<dyn GitHubIntegration>>,
) -> ApiDispatcher {
    ApiDispatcher {
        oauth_discovery: OAuthDiscovery::new("https://api.example.com", "https://app.example.com"),
        builds: Arc::new(Unimock::new(())),
        agent_sessions: Arc::new(Unimock::new(())),
        file_diffs: Arc::new(Unimock::new(())),
        branch_sandboxes: false,
        pull_requests: None,
        agent_logins: None,
        health: Arc::new(Unimock::new(())),
        viewer: Arc::new(Unimock::new(())),
        auth,
        platform: Arc::new(Unimock::new(())),
        github,
        billing: None,
        access: Arc::new(Unimock::new(())),
        preview_hash_slots: Default::default(),
        connect: Arc::new(Unimock::new(())),
    }
}

/// Create the identity used by authenticated dispatch tests.
pub(super) fn identity() -> SessionIdentity {
    let now: DateTime<Utc> = "2026-09-27T09:00:00Z".parse().unwrap();
    let user_id = UserId(Uuid::from_u128(7));
    SessionIdentity::for_session(
        Session {
            token_hash: hash("session"),
            user_id,
            csrf_token: "csrf".to_owned(),
            created_at: now,
            expires_at: now + Duration::days(30),
            last_seen_at: now,
        },
        User {
            id: user_id,
            email: "person@example.com".to_owned(),
            name: "Person".to_owned(),
            created_at: now,
        },
    )
}

/// Return the body for a configured optional operation.
pub(super) fn valid_body(operation: Operation) -> Vec<u8> {
    match operation {
        Operation::VerifyPreviewSignIn => br#"{"password":"preview password"}"#.to_vec(),
        Operation::ConnectGitHub | Operation::StartGitHubSignIn => b"{}".to_vec(),
        Operation::VerifyGitHubSignIn => {
            br#"{"code":"code","state":"state","codeVerifier":"verifier"}"#.to_vec()
        }
        Operation::InstallGitHubApp => {
            br#"{"workspaceId":"00000000-0000-0000-0000-000000000007"}"#.to_vec()
        }
        Operation::CompleteGitHubInstallation => {
            br#"{"installationId":7,"state":"state","codeVerifier":"verifier"}"#.to_vec()
        }
        Operation::SetAccountAgentLogin | Operation::SetWorkspaceAgentLogin => {
            br#"{"kind":"api-key","apiKey":"test-key"}"#.to_vec()
        }
        Operation::SetAgentOverageLimit => br#"{"limitUsd":0}"#.to_vec(),
        Operation::CreateAgentBranch => br#"{"startBranch":"main","message":"Start"}"#.to_vec(),
        Operation::CreateAgentBranchSession => br#"{"message":"Start"}"#.to_vec(),
        Operation::SendAgentSessionMessage => br#"{"body":"Continue"}"#.to_vec(),
        _ => Vec::new(),
    }
}

pub(super) fn optional_operations() -> Vec<Operation> {
    routes()
        .into_iter()
        .map(|route| route.operation_id)
        .filter(|operation| operation.optional_configuration().is_some())
        .collect()
}

pub(super) fn invalid_credential_requests(operation: Operation) -> [Request; 2] {
    let mut mixed = request(
        operation,
        valid_body(operation),
        Some(APP_ORIGIN),
        Some("csrf"),
    );
    mixed.authorization = Ok(Some("fixture".to_owned()));
    let mut malformed = request(
        operation,
        valid_body(operation),
        Some(APP_ORIGIN),
        Some("csrf"),
    );
    malformed.credential = None;
    malformed.authorization = Err(InvalidBearer);
    [mixed, malformed]
}

/// Build the dispatcher input with a session and webhook headers.
pub(super) fn request(
    operation: Operation,
    body: Vec<u8>,
    origin: Option<&str>,
    csrf: Option<&str>,
) -> Request {
    Request {
        operation,
        params: HashMap::new(),
        body,
        body_error: None,
        credential: Some("session".to_owned()),
        authorization: Ok(None),
        csrf: csrf.map(str::to_owned),
        origin: origin.map(str::to_owned),
        peer: "127.0.0.1".to_owned(),
        query: String::new(),
        mutating: true,
        webhook: Some(WebhookHeaders {
            delivery_id: "delivery".to_owned(),
            event: "push".to_owned(),
            signature: "sha256=signature".to_owned(),
        }),
        billing_signature: None,
    }
}
