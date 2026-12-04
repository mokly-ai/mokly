//! Public login metadata for the account and workspace settings.

use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_logins::AgentLoginKind;
use serde::Serialize;
use utoipa::ToSchema;

/// The agent and credential kind of a connected login.
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentLogin)]
pub(crate) struct AgentLoginView {
    agent: SessionAgent,
    kind: Kind,
}

#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentLoginKind)]
enum Kind {
    Subscription,
    ApiKey,
    Endpoint,
}

impl AgentLoginView {
    pub(super) fn new(agent: SessionAgent, kind: AgentLoginKind) -> Self {
        let kind = match kind {
            AgentLoginKind::Subscription => Kind::Subscription,
            AgentLoginKind::ApiKey => Kind::ApiKey,
            AgentLoginKind::Endpoint => Kind::Endpoint,
        };
        Self { agent, kind }
    }
}
