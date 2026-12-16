//! Account and workspace agent login operations.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use mkc_domain::values::SessionAgent;
use utoipa::OpenApi;

use crate::agent_logins::input::{SetAgentLogin, SetWorkspaceAgentLogin};
use crate::agent_logins::views::AgentLoginView;
use crate::payload::Page;

use super::parameters::{Csrf, Cursor, Limit, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    list_account_logins,
    set_account_login,
    remove_account_login,
    list_workspace_logins,
    set_workspace_login,
    remove_workspace_login
))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/account/agent-logins",
    operation_id = "listAccountAgentLogins",
    tag = "Account",
    summary = "List your agent logins.",
    params(Cursor, Limit),
    responses(
        (status = 200, description = "Login metadata.", body = Page<AgentLoginView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_account_logins() {}

#[utoipa::path(
    put,
    path = "/v1/account/agent-logins/{agent}",
    operation_id = "setAccountAgentLogin",
    tag = "Account",
    summary = "Connect or replace your agent login.",
    params(("agent" = SessionAgent, Path), Csrf, Origin),
    request_body(
        content = SetAgentLogin,
        content_type = "application/json",
        description = "Use an API key or an endpoint for Codex. A Codex subscription returns `validation-failed`."
    ),
    responses(
        (status = 200, description = "Login metadata.", body = AgentLoginView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn set_account_login() {}

#[utoipa::path(
    delete,
    path = "/v1/account/agent-logins/{agent}",
    operation_id = "removeAccountAgentLogin",
    tag = "Account",
    summary = "Remove your agent login.",
    params(("agent" = SessionAgent, Path), Csrf, Origin),
    responses(
        (status = 204, description = "Login removed or already absent."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn remove_account_login() {}

#[utoipa::path(
    get,
    path = "/v1/workspaces/{workspaceId}/agent-logins",
    operation_id = "listWorkspaceAgentLogins",
    tag = "Workspace",
    summary = "List the workspace's agent logins.",
    params(("workspaceId" = String, Path, format = "uuid"), Cursor, Limit),
    responses(
        (status = 200, description = "Login metadata.", body = Page<AgentLoginView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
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
fn list_workspace_logins() {}

#[utoipa::path(
    put,
    path = "/v1/workspaces/{workspaceId}/agent-logins/{agent}",
    operation_id = "setWorkspaceAgentLogin",
    tag = "Workspace",
    summary = "Connect or replace an agent login as an owner or admin.",
    params(("workspaceId" = String, Path, format = "uuid"), ("agent" = SessionAgent, Path), Csrf, Origin),
    request_body(content = SetWorkspaceAgentLogin, content_type = "application/json"),
    responses(
        (status = 200, description = "Login metadata.", body = AgentLoginView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn set_workspace_login() {}

#[utoipa::path(
    delete,
    path = "/v1/workspaces/{workspaceId}/agent-logins/{agent}",
    operation_id = "removeWorkspaceAgentLogin",
    tag = "Workspace",
    summary = "Remove an agent login as an owner or admin.",
    params(("workspaceId" = String, Path, format = "uuid"), ("agent" = SessionAgent, Path), Csrf, Origin),
    responses(
        (status = 204, description = "Login removed or already absent."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn remove_workspace_login() {}
