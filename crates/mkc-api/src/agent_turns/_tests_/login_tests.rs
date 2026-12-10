//! Login admission respects own logins and reports the payer's credit facts.

#![allow(clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use mkc_billing::entitlements::{Entitlements, EntitlementsMock};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, SessionAgent};
use mkc_store_interface::agent_logins::{
    AgentLogin, AgentLoginKind, AgentLoginsMock, TurnLogin, TurnLoginCandidates,
};
use serde_json::json;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::error::{AgentSessionError, ApiError};
use crate::model_gateway::issuer::TurnCredentialIssuerMock;

use super::super::fixtures::{AT, pool, service};
use super::super::service::AgentTurnService;
use super::TurnPayer;

const PAYER: TurnPayer = TurnPayer {
    workspace: OrganizationId(Uuid::from_u128(1)),
    starter: UserId(Uuid::from_u128(2)),
    agent: SessionAgent::Claude,
};

#[test]
fn no_own_login_reports_available_key_and_spent_credit_facts() {
    for (has_key, plan, wire_plan, resets_at) in [
        (false, Plan::Free, "free", None),
        (false, Plan::Team, "team", None),
        (true, Plan::Free, "free", None),
        (true, Plan::Team, "team", Some("1970-01-31T00:00:00Z")),
    ] {
        let mut queries = Unimock::new(
            AgentLoginsMock::turn_login_candidates
                .some_call(matching!((starter, workspace, agent) if *starter == PAYER.starter && *workspace == PAYER.workspace && *agent == PAYER.agent))
                .returns(Ok(TurnLoginCandidates::default())),
        );
        let issuer = Unimock::new(
            TurnCredentialIssuerMock::mokly_credits
                .some_call(matching!())
                .returns(has_key),
        );
        let credits = has_key.then(|| {
            let mock = Unimock::new(
                EntitlementsMock::mokly_credits_available
                    .some_call(matching!((_, workspace, starter, at) if *workspace == PAYER.workspace && *starter == PAYER.starter && *at == AT))
                    .returns(Ok(false)),
            );
            let entitlements: Arc<dyn Entitlements> = Arc::new(mock);
            entitlements
        });
        let service = service(Some(Arc::new(issuer)), credits, None);
        let response = service.admit_login(&mut queries, PAYER, &pool(plan), AT);
        let Err(ApiError::AgentSession(AgentSessionError::LoginRequired(data))) = response else {
            panic!("expected a login refusal, got {response:?}");
        };
        assert_eq!(
            serde_json::to_value(data).unwrap(),
            json!({"plan": wire_plan, "creditsSpent": has_key, "resetsAt": resets_at}),
        );
    }
}

#[test]
fn an_own_login_does_not_check_mokly_credits() {
    let login = AgentLogin {
        id: Uuid::from_u128(3),
        kind: AgentLoginKind::Subscription,
        refused: false,
    };
    let mut queries = Unimock::new(
        AgentLoginsMock::turn_login_candidates
            .some_call(matching!((starter, workspace, agent) if *starter == PAYER.starter && *workspace == PAYER.workspace && *agent == PAYER.agent))
            .returns(Ok(TurnLoginCandidates {
                personal: Some(login),
                workspace: None,
            })),
    );
    let service = service(None, None, None);
    assert_eq!(
        service
            .admit_login(&mut queries, PAYER, &pool(Plan::Free), AT)
            .unwrap(),
        TurnLogin::Personal(login),
    );
}
