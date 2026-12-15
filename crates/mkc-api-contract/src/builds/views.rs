//! Build resource and log responses omit credentials and worker fences.

use chrono::{DateTime, Utc};
use mkc_domain::ids::{BuildId, ProjectId, PublicationId};
use serde::Serialize;
use utoipa::ToSchema;

use crate::viewer::views::PublicationPullRequest;

use super::state::{BuildFailureView, BuildStateView, BuildStreamView, BuildTriggerView};
use super::step::BuildStepView;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct Build {
    #[schema(inline, format = Uuid)]
    pub id: BuildId,
    #[schema(inline, format = Uuid)]
    pub project_id: ProjectId,
    pub state: BuildStateView,
    #[schema(inline)]
    pub trigger: BuildTriggerView,
    pub branch: String,
    #[schema(pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: String,
    #[schema(required)]
    pub pull_request: Option<PublicationPullRequest>,
    #[schema(required)]
    pub base_ref: Option<String>,
    pub step: BuildStepView,
    #[schema(format = DateTime)]
    pub created_at: DateTime<Utc>,
    #[schema(required, format = DateTime)]
    pub started_at: Option<DateTime<Utc>>,
    #[schema(required, format = DateTime)]
    pub finished_at: Option<DateTime<Utc>>,
    #[schema(minimum = 0)]
    pub attempt: i32,
    #[schema(required)]
    pub failure: Option<Failure>,
    #[schema(required, value_type = Option<Uuid>)]
    pub publication_id: Option<PublicationId>,
    #[schema(required, value_type = Option<Uuid>)]
    pub superseded_by: Option<BuildId>,
    /// True only for an authorized caller and a queued or running build whose upload has not committed.
    pub can_cancel: bool,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = BuildFailure)]
pub struct Failure {
    pub step: BuildStepView,
    #[schema(inline)]
    pub cause: BuildFailureView,
    #[schema(required)]
    pub exit_code: Option<i32>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct BuildSummary {
    #[schema(inline, format = Uuid)]
    pub id: BuildId,
    pub state: BuildStateView,
    #[schema(format = DateTime)]
    pub created_at: DateTime<Utc>,
    #[schema(pattern = "^([a-f0-9]{40}|[a-f0-9]{64})$")]
    pub head_sha: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = BuildLog)]
pub struct Log {
    #[schema(max_items = 100)]
    pub chunks: Vec<LogChunk>,
    #[schema(minimum = 0)]
    pub next_after: i64,
    pub complete: bool,
    #[schema(required)]
    pub elision: Option<Elision>,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = BuildLogChunk)]
pub struct LogChunk {
    #[schema(minimum = 1)]
    pub sequence: i64,
    #[schema(minimum = 1)]
    pub attempt: i32,
    pub step: BuildStepView,
    #[schema(inline)]
    pub stream: BuildStreamView,
    /// UTF-8 with replacement. Terminal escapes and controls other than tab,
    /// newline and carriage return are removed. Within a chunk, `\r\n` becomes
    /// `\n`. A lone `\r` stays, including at the end of a chunk.
    pub text: String,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = BuildLogElision)]
pub struct Elision {
    #[schema(minimum = 0)]
    pub after_sequence: i64,
    #[schema(minimum = 1)]
    pub bytes: i64,
}
