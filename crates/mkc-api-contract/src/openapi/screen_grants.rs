//! Screen grant operation contract.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::screen_grant::ScreenGrantView;

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(issue_screen_grant))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-branches/{branchId}/screen-grants",
    operation_id = "issueScreenGrant",
    tag = "Workspace",
    summary = "Issue one-use access to the live screens of an agent branch.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("branchId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 201, description = "One-use screen grant. The response uses no-store.", body = ScreenGrantView, content_type = "application/json"),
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
fn issue_screen_grant() {}
