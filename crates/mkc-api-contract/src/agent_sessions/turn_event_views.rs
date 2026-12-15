//! The closed REST shapes nested in session turn events.

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionTool)]
pub struct ToolView {
    pub id: String,
    pub name: String,
    pub kind: ToolKindView,
    pub target: String,
    pub state: ToolStateView,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionToolKind)]
pub enum ToolKindView {
    Read,
    Search,
    Create,
    Edit,
    Run,
    Computer,
    Other,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionToolState)]
pub enum ToolStateView {
    Running,
    Done,
    Stopped,
    Failed,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionTurnState)]
pub enum TurnEndStateView {
    Finished,
    Stopped,
    Failed,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSessionTurnCause)]
pub enum TurnEndCauseView {
    Member,
    TimeLimit,
    Minutes,
    Credits,
    Sandbox,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentSessionTurnFile)]
pub struct TurnFileView {
    pub path: String,
    #[schema(required)]
    pub previous_path: Option<String>,
    pub change: TurnFileChangeView,
    #[schema(maximum = 9007199254740991.0)]
    pub added: u64,
    #[schema(maximum = 9007199254740991.0)]
    pub removed: u64,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
#[schema(as = AgentSessionTurnFileChange)]
pub enum TurnFileChangeView {
    Added,
    Modified,
    Deleted,
    Renamed,
    Untracked,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(deny_unknown_fields)]
#[schema(as = AgentSessionTurnError)]
pub struct TurnErrorView {
    pub code: String,
    pub message: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = AgentSessionTurnEndReason)]
pub enum TurnEndReasonView {
    BackgroundWorkLimit,
}
