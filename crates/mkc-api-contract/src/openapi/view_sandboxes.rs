//! Contracts for the view sandbox of a branch or pull request with no ready publication.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::screen_grant::ScreenGrantView;
use crate::agent_sessions::view_sandbox::{
    StartViewSandbox, StartViewSandboxAnswer, StartViewSandboxMode, ViewSandboxView,
};

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(start, get, report, issue_screen_grant))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/view-sandboxes",
    operation_id = "startViewSandbox",
    tag = "Workspace",
    summary = "Start a view sandbox or prepare the observed head of a reference.",
    description = "Needs project read access. A reader with no credential can call it for a public project. Without a mode, the route starts, resumes or returns the view sandbox. Background mode requires the exact observed head and never resumes a sandbox. Its answer names no build or build details.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("mode" = inline(Option<StartViewSandboxMode>), Query, nullable = false),
        Csrf, Origin,
    ),
    request_body(content = StartViewSandbox, content_type = "application/json"),
    responses(
        (status = 200, description = "The view sandbox, or the outcome of background preparation.", body = StartViewSandboxAnswer, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security((), ("session" = [])),
    extensions(("x-reasons" = json!([
        reasons::AGENT_MINUTES_SPENT,
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::PLAN_REQUIRED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
        reasons::VIEW_SANDBOX_INELIGIBLE,
    ])))
)]
fn start() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}",
    operation_id = "getViewSandbox",
    tag = "Workspace",
    summary = "Read a view sandbox of the project.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("viewSandboxId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "View sandbox.", body = ViewSandboxView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security((), ("session" = [])),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/reader",
    operation_id = "reportViewSandboxReader",
    tag = "Workspace",
    summary = "Record that a reader shows the view sandbox, while its sandbox starts or runs. The report never starts or resumes a sandbox.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("viewSandboxId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 204, description = "Report recorded, or the view sandbox's sandbox is paused or lost."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security((), ("session" = [])),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn report() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants",
    operation_id = "issueViewSandboxScreenGrant",
    tag = "Workspace",
    summary = "Issue one-use access to the live screens of a view sandbox.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("viewSandboxId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 201, description = "One-use screen grant. The response uses no-store.", body = ScreenGrantView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security((), ("session" = [])),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn issue_screen_grant() {}
