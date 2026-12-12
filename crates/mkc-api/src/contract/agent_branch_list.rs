//! The contract of the project's newest-first agent branch list.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::views::AgentBranchView;
use crate::payload::Page;

use super::parameters::{Cursor, Limit};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(list))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-branches",
    operation_id = "listAgentBranches",
    tag = "Workspace",
    summary = "List a project's agent branches, newest first.",
    params(("projectId" = String, Path, format = "uuid"), Cursor, Limit),
    responses(
        (status = 200, description = "Newest-first agent branch page.", body = Page<AgentBranchView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list() {}
