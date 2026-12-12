//! Contract for proposing a free agent branch name for the New branch dialog.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::views::AgentBranchNameSuggestion;

use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(suggest_name))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-branches/name-suggestion",
    operation_id = "suggestAgentBranchName",
    tag = "Workspace",
    summary = "Suggest a free agent branch name for the reader without reserving it.",
    params(("projectId" = String, Path, format = "uuid")),
    responses(
        (status = 200, description = "A name for the reader's GitHub login that no agent branch of the project had when read.", body = AgentBranchNameSuggestion, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn suggest_name() {}
