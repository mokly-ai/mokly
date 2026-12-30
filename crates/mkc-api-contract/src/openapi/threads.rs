//! Contracts of the threads of a project.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::payload::Page;
use crate::threads::input::{CreateThread, OpenThread, UpdateThread};
use crate::threads::query::ThreadQuery;
use crate::threads::views::{CreatedThread, ThreadView};

use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(list, create, open, get, update))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/threads",
    operation_id = "listThreads",
    tag = "Workspace",
    summary = "List a project's threads, newest activity first.",
    description = "Requires project member access. The thread ID breaks ties.",
    params(("projectId" = String, Path, format = "uuid"), ThreadQuery),
    responses(
        (status = 200, description = "Thread page.", body = Page<ThreadView>, content_type = "application/json"),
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
    post,
    path = "/v1/projects/{projectId}/threads",
    operation_id = "createThread",
    tag = "Workspace",
    summary = "Make a thread and its branch on GitHub, with a first message to Claude or without one.",
    description = "Supply `title`, `message` or both. Supply `model`, `effort`, `attachments` and `context` only with a message.",
    params(("projectId" = String, Path, format = "uuid"), Csrf, Origin),
    request_body(content = CreateThread, content_type = "application/json"),
    responses(
        (status = 201, description = "New thread. The branch and the session are null without a message.", body = CreatedThread, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::AGENT_LOGIN_REQUIRED,
        reasons::AGENT_MESSAGES_PAUSED,
        reasons::AGENT_MINUTES_SPENT,
        reasons::AGENT_SANDBOX_LIMIT,
        reasons::BRANCH_REFUSED,
        reasons::CSRF_REJECTED,
        reasons::GITHUB_SIGN_IN_REQUIRED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::PLAN_REQUIRED,
        reasons::RATE_LIMITED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::START_BRANCH_MISSING,
        reasons::UNAUTHENTICATED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn create() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/threads/open",
    operation_id = "openThread",
    tag = "Workspace",
    summary = "Answer the thread of an existing branch, and make or restore it when needed.",
    description = "Supply exactly one of `branch` and `pullRequest`.",
    params(("projectId" = String, Path, format = "uuid"), Csrf, Origin),
    request_body(content = OpenThread, content_type = "application/json"),
    responses(
        (status = 200, description = "The active thread of the branch.", body = ThreadView, content_type = "application/json"),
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
fn open() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/threads/{threadRef}",
    operation_id = "getThread",
    tag = "Workspace",
    summary = "Read a thread by its UUID or its short ID.",
    params(("projectId" = String, Path, format = "uuid"), ("threadRef" = String, Path, description = "The thread's UUID or its short ID.")),
    responses(
        (status = 200, description = "Current thread.", body = ThreadView, content_type = "application/json"),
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
    patch,
    path = "/v1/projects/{projectId}/threads/{threadRef}",
    operation_id = "updateThread",
    tag = "Workspace",
    summary = "Rename a thread, change its branch, archive it or restore it.",
    description = "Supply one or more fields. The last write wins.",
    params(("projectId" = String, Path, format = "uuid"), ("threadRef" = String, Path, description = "The thread's UUID or its short ID."), Csrf, Origin),
    request_body(content = UpdateThread, content_type = "application/json"),
    responses(
        (status = 200, description = "Changed thread.", body = ThreadView, content_type = "application/json"),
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
        reasons::THREAD_BRANCH_TAKEN,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn update() {}
