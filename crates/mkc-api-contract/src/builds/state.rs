//! Public build values.

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
#[schema(as = BuildState)]
pub enum BuildStateView {
    Queued,
    Running,
    Published,
    Failed,
    TimedOut,
    Superseded,
    Cancelled,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum BuildTriggerView {
    Push,
    PullRequest,
    Setup,
    Request,
    Rerun,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum BuildFailureView {
    Exit,
    UploadRejected,
    UnsupportedLockfile,
    UnsupportedMoklyVersion,
    UncommittedChanges,
    OutputLimit,
    Deadline,
    Idle,
    PlanRequired,
    Infrastructure,
    RepositoryUnavailable,
}

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum BuildStreamView {
    Stdout,
    Stderr,
    System,
}
