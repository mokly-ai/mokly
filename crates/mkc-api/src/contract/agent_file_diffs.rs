//! Contract for reading the current diff of one changed file of an agent turn.

#![expect(
    dead_code,
    reason = "The contract stub describes the operation executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::file_diff::view::AgentFileDiffView;

use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(get))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/turns/{turnId}/files/{index}/diff",
    operation_id = "getAgentTurnFileDiff",
    tag = "Workspace",
    summary = "Read the current diff of a file listed in a turn's end event.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        ("turnId" = String, Path, format = "uuid"),
        ("index" = u64, Path, minimum = 0, maximum = 9007199254740991.0),
    ),
    responses(
        (status = 200, description = "Runner file diff outcome.", body = AgentFileDiffView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::AGENT_RUNNER_UNAVAILABLE,
        reasons::AGENT_SANDBOX_LOST,
        reasons::AGENT_SANDBOX_PAUSED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get() {}
