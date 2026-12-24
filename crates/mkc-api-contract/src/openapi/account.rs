//! Account operation contracts.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::input::{MagicLink, Name, PreviewCredential, VerifyLink};
use crate::payload::Page;
use crate::views::account::{MagicLinkView, SessionIssuedView, SessionRead, SessionView, UserView};
use crate::views::projects::AccountProjectView;

use super::error::Error;
use super::parameter_schemas::PositiveInteger;
use super::parameters::{Csrf, Cursor, Limit, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(
    get_session,
    list_account_projects,
    sign_out,
    rotate_session,
    send_magic_link,
    verify_preview_sign_in,
    verify_magic_link,
    update_account
))]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/session",
    operation_id = "getSession",
    tag = "Account",
    summary = "Read the current user and permissions.",
    description = "A bearer credential requires `account:read`.",
    responses(
        (status = 200, description = "Successful operation.", body = SessionRead, content_type = "application/json"),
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
fn get_session() {}

#[utoipa::path(
    get,
    path = "/v1/account/projects",
    operation_id = "listAccountProjects",
    tag = "Account",
    summary = "List projects the caller can open through membership or direct grants.",
    description = "Requires a user credential with `projects:read`. A personal API key can limit the results to selected projects.",
    params(Cursor, Limit),
    responses(
        (status = 200, description = "Successful operation.", body = Page<AccountProjectView>, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn list_account_projects() {}

#[utoipa::path(
    delete,
    path = "/v1/session",
    operation_id = "signOut",
    tag = "Account",
    summary = "End the current session.",
    params(
        Csrf,
        Origin,
    ),
    responses(
        (status = 204, description = "Successful operation.",
            headers(
                ("Set-Cookie" = String),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn sign_out() {}

#[utoipa::path(
    post,
    path = "/v1/session",
    operation_id = "rotateSession",
    tag = "Workspace",
    summary = "Rotate the session and CSRF credentials.",
    params(
        Csrf,
        Origin,
    ),
    responses(
        (status = 200, description = "Successful operation.", body = SessionView, content_type = "application/json",
            headers(
                ("Set-Cookie" = String),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn rotate_session() {}

#[utoipa::path(
    post,
    path = "/v1/auth/magic-links",
    operation_id = "sendMagicLink",
    tag = "Account",
    summary = "Send a sign-in link without revealing account existence.",
    params(
        Origin,
    ),
    request_body(content = MagicLink, content_type = "application/json"),
    responses(
        (status = 202, description = "Successful operation.", body = MagicLinkView, content_type = "application/json"),
        (status = 429, description = "Persistent email or peer admission limit reached.", body = Error, content_type = "application/json",
            headers(
                ("Retry-After" = inline(PositiveInteger), description = "Seconds until another request can be admitted."),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn send_magic_link() {}

#[utoipa::path(
    post,
    path = "/v1/auth/preview",
    operation_id = "verifyPreviewSignIn",
    tag = "Account",
    summary = "Exchange the preview password for a session cookie.",
    params(
        Origin,
    ),
    request_body(content = PreviewCredential, content_type = "application/json"),
    responses(
        (status = 200, description = "Successful operation.", body = SessionIssuedView, content_type = "application/json",
            headers(
                ("Set-Cookie" = String),
            )
        ),
        (status = 429, description = "Persistent peer admission limit reached.", body = Error, content_type = "application/json",
            headers(
                ("Retry-After" = inline(PositiveInteger), description = "Seconds until another request can be admitted."),
            )
        ),
        (status = 503, description = "Preview sign-in configuration is absent, or the full password queue refused the attempt before peer admission.", body = Error, content_type = "application/json"),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::MAGIC_LINK_INVALID,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn verify_preview_sign_in() {}

#[utoipa::path(
    post,
    path = "/v1/auth/callback",
    operation_id = "verifyMagicLink",
    tag = "Account",
    summary = "Consume a magic link and issue a session cookie.",
    params(
        Origin,
    ),
    request_body(content = VerifyLink, content_type = "application/json"),
    responses(
        (status = 200, description = "Successful operation.", body = SessionIssuedView, content_type = "application/json",
            headers(
                ("Set-Cookie" = String),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::MAGIC_LINK_EXPIRED,
        reasons::MAGIC_LINK_INVALID,
        reasons::MAGIC_LINK_USED,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SIGN_UPS_CLOSED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn verify_magic_link() {}

#[utoipa::path(
    patch,
    path = "/v1/account",
    operation_id = "updateAccount",
    tag = "Workspace",
    summary = "Update your display name.",
    params(
        Csrf,
        Origin,
    ),
    request_body(content = Name, content_type = "application/json"),
    responses(
        (status = 200, description = "Successful operation.", body = UserView, content_type = "application/json"),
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
fn update_account() {}
