//! API key lifecycle contracts.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::payload::Page;
use crate::views::api_keys::{
    ApiKeyCreated, ApiKeyView, CreatePersonalApiKey, CreateProjectApiKey,
};

use super::parameters::{Csrf, Cursor, Limit, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    list_personal_api_keys,
    create_personal_api_key,
    revoke_personal_api_key,
    list_project_api_keys,
    create_project_api_key,
    revoke_project_api_key
))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/account/api-keys",
    operation_id = "listPersonalApiKeys",
    tag = "Account",
    summary = "List personal key metadata.",
    params(Cursor, Limit),
    responses(
        (status = 200, description = "Successful operation.", body = Page<ApiKeyView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_personal_api_keys() {}

#[utoipa::path(
    post,
    path = "/v1/account/api-keys",
    operation_id = "createPersonalApiKey",
    tag = "Account",
    summary = "Create a personal key and reveal it once.",
    params(Csrf, Origin),
    request_body(content = CreatePersonalApiKey, content_type = "application/json"),
    responses(
        (status = 201, description = "Successful operation.", body = ApiKeyCreated, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn create_personal_api_key() {}

#[utoipa::path(
    delete,
    path = "/v1/account/api-keys/{keyId}",
    operation_id = "revokePersonalApiKey",
    tag = "Account",
    summary = "Revoke a personal key.",
    params(("keyId" = String, Path, format = "uuid"), Csrf, Origin),
    responses(
        (status = 204, description = "Successful operation."),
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
fn revoke_personal_api_key() {}

#[utoipa::path(
    get,
    path = "/v1/projects/{projectId}/api-keys",
    operation_id = "listProjectApiKeys",
    tag = "Workspace",
    summary = "List project key metadata.",
    params(("projectId" = String, Path, format = "uuid"), Cursor, Limit),
    responses(
        (status = 200, description = "Successful operation.", body = Page<ApiKeyView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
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
fn list_project_api_keys() {}

#[utoipa::path(
    post,
    path = "/v1/projects/{projectId}/api-keys",
    operation_id = "createProjectApiKey",
    tag = "Workspace",
    summary = "Create a project key and reveal it once.",
    params(("projectId" = String, Path, format = "uuid"), Csrf, Origin),
    request_body(content = CreateProjectApiKey, content_type = "application/json"),
    responses(
        (status = 201, description = "Successful operation.", body = ApiKeyCreated, content_type = "application/json"),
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
fn create_project_api_key() {}

#[utoipa::path(
    delete,
    path = "/v1/projects/{projectId}/api-keys/{keyId}",
    operation_id = "revokeProjectApiKey",
    tag = "Workspace",
    summary = "Revoke a project key.",
    params(("projectId" = String, Path, format = "uuid"), ("keyId" = String, Path, format = "uuid"), Csrf, Origin),
    responses(
        (status = 204, description = "Successful operation."),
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
fn revoke_project_api_key() {}
