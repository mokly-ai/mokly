//! The contract of the reader report of an agent branch, which keeps its sandbox from the
//! idle pause while a reader shows the branch.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(report))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-branches/{branchId}/reader",
    operation_id = "reportAgentBranchReader",
    tag = "Workspace",
    summary = "Record that a reader shows the agent branch, while its sandbox starts or runs. The report never starts or resumes a sandbox.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("branchId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 204, description = "Report recorded, or the branch's sandbox is paused or lost."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn report() {}
