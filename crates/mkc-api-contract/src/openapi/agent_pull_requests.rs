//! The contract of Open pull request of an agent branch.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::views::AgentBranchPullRequestView;

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(open))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-branches/{branchId}/pull-request",
    operation_id = "openAgentBranchPullRequest",
    tag = "Workspace",
    summary = "Open the agent branch's pull request with the reader's GitHub token, or answer the branch's open pull request.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("branchId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 200, description = "The open pull request of the branch into the same base, which GitHub already had.", body = AgentBranchPullRequestView, content_type = "application/json"),
        (status = 201, description = "The opened pull request.", body = AgentBranchPullRequestView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::GITHUB_SIGN_IN_REQUIRED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::PULL_REQUEST_NO_COMMITS,
        reasons::RATE_LIMITED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::START_BRANCH_MISSING,
        reasons::UNAUTHENTICATED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn open() {}
