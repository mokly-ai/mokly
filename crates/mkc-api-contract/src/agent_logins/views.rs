//! Public login metadata for the account and workspace settings.

use mkc_domain::values::SessionAgent;
use serde::Serialize;
use utoipa::ToSchema;

/// The agent, credential kind and readiness of a connected login.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentLogin)]
pub struct AgentLoginView {
    pub agent: SessionAgent,
    pub kind: Kind,
    pub state: State,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentLoginKind)]
pub enum Kind {
    Subscription,
    ApiKey,
    Endpoint,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentLoginState)]
pub enum State {
    Ready,
    Refused,
}
