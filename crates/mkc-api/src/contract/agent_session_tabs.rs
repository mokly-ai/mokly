//! Contracts for hiding and showing a session's tab for the reader only.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(hide, show))]
pub(super) struct Doc;

#[utoipa::path(
    put,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/hidden",
    operation_id = "hideAgentSessionTab",
    tag = "Workspace",
    summary = "Hide a session's tab for the reader only.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 204, description = "Tab hidden, or already hidden."),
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
fn hide() {}

#[utoipa::path(
    delete,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/hidden",
    operation_id = "showAgentSessionTab",
    tag = "Workspace",
    summary = "Show a session's tab again for the reader.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 204, description = "Tab shown, or it was not hidden."),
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
fn show() {}
