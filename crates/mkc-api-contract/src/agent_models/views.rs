//! The model list and the default choice of the deployment, and the choice that both use.

use mkc_domain::values::{AgentEffort, AgentModelId, SessionAgent};
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

/// A model ID with its agent and an effort: the default choice, or a favourite.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(deny_unknown_fields)]
pub struct AgentChoice {
    pub agent: SessionAgent,
    pub model: AgentModelId,
    pub effort: AgentEffort,
}

/// The model list of the deployment, in its order, and its default choice.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentModels)]
pub struct AgentModelsView {
    /// Each model ID once. The models of each agent stand together, the most able first.
    pub models: Vec<AgentModelView>,
    pub default_choice: AgentChoice,
}

/// One model of the list.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentModel)]
pub struct AgentModelView {
    pub agent: SessionAgent,
    pub model: AgentModelId,
    /// The name that the app shows, such as "Opus 5.5".
    #[schema(min_length = 1)]
    pub label: String,
    /// The efforts that the model accepts, lowest first.
    #[schema(min_items = 1)]
    pub efforts: Vec<AgentEffort>,
}
