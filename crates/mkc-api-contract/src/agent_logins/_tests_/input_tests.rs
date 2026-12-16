//! Agent login credentials accepted by the account and workspace contracts.

#![allow(clippy::unwrap_used)]

use mkc_domain::values::SessionAgent;
use serde_json::error::Category;

use crate::error::ApiError;

use super::{SetAgentLogin, SetWorkspaceAgentLogin};

#[test]
fn codex_accepts_api_keys_and_endpoints_for_accounts_and_workspaces() {
    let agent = serde_json::from_str::<SessionAgent>(r#""codex""#).unwrap();
    assert_eq!(agent, SessionAgent::Codex);
    for body in [
        r#"{"kind":"api-key","apiKey":"fixture-key"}"#,
        r#"{"kind":"endpoint","url":"https://models.example.com","apiKey":"fixture-key"}"#,
    ] {
        let account = serde_json::from_str::<SetAgentLogin>(body).unwrap();
        assert!(account.validate_for_agent(agent).is_ok(), "{body}");
        let workspace = serde_json::from_str::<SetWorkspaceAgentLogin>(body).unwrap();
        assert!(
            SetAgentLogin::Shared(workspace)
                .validate_for_agent(agent)
                .is_ok(),
            "{body}"
        );
    }
}

#[test]
fn only_personal_claude_logins_accept_subscriptions() {
    let body = r#"{"kind":"subscription","token":"fixture-token"}"#;
    let account = serde_json::from_str::<SetAgentLogin>(body).unwrap();
    account.validate_for_agent(SessionAgent::Claude).unwrap();
    assert!(matches!(
        account.validate_for_agent(SessionAgent::Codex),
        Err(ApiError::ValidationFailed)
    ));
    let workspace = serde_json::from_str::<SetWorkspaceAgentLogin>(body);
    assert!(matches!(workspace, Err(error) if error.classify() == Category::Data));
}
