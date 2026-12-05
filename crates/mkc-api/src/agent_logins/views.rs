//! Public login metadata for the account and workspace settings.

use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::AgentLoginKind;
use serde::Serialize;
use utoipa::ToSchema;

/// The agent, credential kind and readiness of a connected login.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentLogin)]
pub(crate) struct AgentLoginView {
    agent: SessionAgent,
    kind: Kind,
    state: State,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentLoginKind)]
enum Kind {
    Subscription,
    ApiKey,
    Endpoint,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentLoginState)]
enum State {
    Ready,
    Refused,
}

impl AgentLoginView {
    pub(super) fn new(agent: SessionAgent, kind: AgentLoginKind, refused: bool) -> Self {
        let kind = match kind {
            AgentLoginKind::Subscription => Kind::Subscription,
            AgentLoginKind::ApiKey => Kind::ApiKey,
            AgentLoginKind::Endpoint => Kind::Endpoint,
        };
        let state = if refused {
            State::Refused
        } else {
            State::Ready
        };
        Self { agent, kind, state }
    }
}
