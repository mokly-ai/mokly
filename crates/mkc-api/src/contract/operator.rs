//! Operator operation contracts: cross-tenant reads for the operators of the environment.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::operator::overview_views::Overview;
use crate::operator::user_views::{UserDetail, UserRow};
use crate::operator::workspace_views::{WorkspaceDetail, WorkspaceRow};
use crate::payload::Page;

use super::parameters::{Cursor, Limit};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    get_operator_overview,
    list_operator_users,
    get_operator_user,
    list_operator_workspaces,
    get_operator_workspace
))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/operator/overview",
    operation_id = "getOperatorOverview",
    tag = "Operator",
    summary = "Read the totals of every tenant and the daily history.",
    description = "Only an operator of the environment reads it. Every other caller, a signed-out caller included, receives `not-found` before the query is read. The totals are counted at the read, and each window of 7, 30 or 90 days ends at the read. The history holds the newest 90 stored days, newest first. The overview takes no query.",
    responses(
        (status = 200, description = "Successful operation.", body = Overview, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_operator_overview() {}

#[utoipa::path(
    get,
    path = "/v1/operator/users",
    operation_id = "listOperatorUsers",
    tag = "Operator",
    summary = "List every account, newest first.",
    description = "Only an operator of the environment reads it. Every other caller, a signed-out caller included, receives `not-found` before the query is read.",
    params(
        ("search" = Option<String>, Query, nullable = false, description = "Keeps the accounts whose email contains this text, ignoring case. An empty or blank search keeps every account."),
        Cursor,
        Limit,
    ),
    responses(
        (status = 200, description = "Newest-first page of accounts.", body = Page<UserRow>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_operator_users() {}

#[utoipa::path(
    get,
    path = "/v1/operator/users/{userId}",
    operation_id = "getOperatorUser",
    tag = "Operator",
    summary = "Read one account.",
    description = "Only an operator of the environment reads it. Every other caller, a signed-out caller included, receives `not-found` before the ID is read. An unknown or deleted account is `not-found` too.",
    params(
        ("userId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Successful operation.", body = UserDetail, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_operator_user() {}

#[utoipa::path(
    get,
    path = "/v1/operator/workspaces",
    operation_id = "listOperatorWorkspaces",
    tag = "Operator",
    summary = "List every workspace, newest first.",
    description = "Only an operator of the environment reads it. Every other caller, a signed-out caller included, receives `not-found` before the query is read.",
    params(
        ("search" = Option<String>, Query, nullable = false, description = "Keeps the workspaces whose slug or name contains this text, ignoring case. An empty or blank search keeps every workspace."),
        Cursor,
        Limit,
    ),
    responses(
        (status = 200, description = "Newest-first page of workspaces.", body = Page<WorkspaceRow>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_operator_workspaces() {}

#[utoipa::path(
    get,
    path = "/v1/operator/workspaces/{workspaceId}",
    operation_id = "getOperatorWorkspace",
    tag = "Operator",
    summary = "Read one workspace with its members, projects and recent activity.",
    description = "Only an operator of the environment reads it. Every other caller, a signed-out caller included, receives `not-found` before the ID is read. An unknown or deleted workspace is `not-found` too. The answer holds records only, never publication content.",
    params(
        ("workspaceId" = String, Path, format = "uuid"),
    ),
    responses(
        (status = 200, description = "Successful operation.", body = WorkspaceDetail, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn get_operator_workspace() {}
