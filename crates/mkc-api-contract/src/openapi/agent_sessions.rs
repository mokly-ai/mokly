//! Contracts for starting and following agent sessions and writing to their logs.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::agent_sessions::event_views::AgentSessionEvent;
use crate::agent_sessions::input::{
    CreateAgentBranch, CreateAgentBranchSession, EventQuery, SendAgentSessionMessage,
};
use crate::agent_sessions::views::{AgentBranchCreated, AgentBranchView, AgentSessionView};
use crate::payload::Page;

use super::parameters::{Csrf, Cursor, Limit, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    create_branch,
    create_session,
    get_branch,
    list,
    get,
    events,
    send,
    stop
))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-branches",
    operation_id = "createAgentBranch",
    tag = "Workspace",
    summary = "Adopt an existing branch as an agent branch, with its first Claude session and message.",
    params(("projectId" = String, Path, format = "uuid"), Csrf, Origin),
    request_body(content = CreateAgentBranch, content_type = "application/json"),
    responses(
        (status = 201, description = "New agent branch and session.", body = AgentBranchCreated, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::AGENT_LOGIN_REQUIRED,
        reasons::AGENT_MESSAGES_PAUSED,
        reasons::AGENT_MINUTES_SPENT,
        reasons::AGENT_SANDBOX_LIMIT,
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
    ])))
)]
fn create_branch() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-branches/{branchId}/sessions",
    operation_id = "createAgentBranchSession",
    tag = "Workspace",
    summary = "Add a Claude session and its first message to an agent branch.",
    params(("projectId" = String, Path, format = "uuid"), ("branchId" = String, Path, format = "uuid"), Csrf, Origin),
    request_body(content = CreateAgentBranchSession, content_type = "application/json"),
    responses(
        (status = 201, description = "New agent session.", body = AgentSessionView, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::AGENT_LOGIN_REQUIRED,
        reasons::AGENT_MESSAGES_PAUSED,
        reasons::AGENT_MINUTES_SPENT,
        reasons::AGENT_SANDBOX_LIMIT,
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
    ])))
)]
fn create_session() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-sessions",
    operation_id = "listAgentSessions",
    tag = "Workspace",
    summary = "List a branch's agent sessions, newest first.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("branch" = String, Query, min_length = 1, max_length = 2048),
        Cursor, Limit,
    ),
    responses(
        (status = 200, description = "Newest-first session page.", body = Page<AgentSessionView>, content_type = "application/json"),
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

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-branches/{branchId}",
    operation_id = "getAgentBranch",
    tag = "Workspace",
    summary = "Read a project member's agent branch.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("branchId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Agent branch.", body = AgentBranchView, content_type = "application/json"),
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
fn get_branch() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}",
    operation_id = "getAgentSession",
    tag = "Workspace",
    summary = "Read a project member's agent session.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Current agent session.", body = AgentSessionView, content_type = "application/json"),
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
fn get() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/events",
    operation_id = "listAgentSessionEvents",
    tag = "Workspace",
    summary = "Read session events in sequence order.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        EventQuery,
    ),
    responses(
        (status = 200, description = "Event page. If more events are stored, nextCursor is the last returned sequence as a decimal string. Send it as after to read the next page.", body = Page<AgentSessionEvent>, content_type = "application/json"),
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
fn events() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/messages",
    operation_id = "sendAgentSessionMessage",
    tag = "Workspace",
    summary = "Record a message from the session starter.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    request_body(content = SendAgentSessionMessage, content_type = "application/json"),
    responses(
        (status = 201, description = "Stored message event.", body = AgentSessionEvent, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::AGENT_LOGIN_REQUIRED,
        reasons::AGENT_MESSAGES_PAUSED,
        reasons::AGENT_MINUTES_SPENT,
        reasons::AGENT_SANDBOX_LIMIT,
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
    ])))
)]
fn send() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/agent-sessions/{sessionId}/stop",
    operation_id = "stopAgentSessionTurn",
    tag = "Workspace",
    summary = "Stop an agent session's current turn.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("sessionId" = String, Path, format = "uuid"),
        Csrf, Origin,
    ),
    responses(
        (status = 204, description = "Stop request processed."),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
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
fn stop() {}
