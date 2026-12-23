//! Google sign-in operation contracts.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::google::input::{Callback, Start};
use crate::google::views::Connection;
use crate::views::account::SessionIssuedView;

use super::error::Error;
use super::parameter_schemas::{NoStore, PositiveInteger};
use super::parameters::Origin;
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(start_google_sign_in, verify_google_sign_in))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/auth/google",
    operation_id = "startGoogleSignIn",
    tag = "Google",
    summary = "Start Google sign-in.",
    params(Origin),
    request_body(content = Start, content_type = "application/json"),
    responses(
        (status = 200, description = "Successful operation.", body = Connection, content_type = "application/json",
            headers(("Cache-Control" = inline(NoStore)))
        ),
        (status = 429, description = "Persistent peer admission limit reached.", body = Error, content_type = "application/json",
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds until another request can be admitted."))
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn start_google_sign_in() {}

#[utoipa::path(
    post,
    path = "/v1/auth/google/callback",
    operation_id = "verifyGoogleSignIn",
    tag = "Google",
    summary = "Complete Google sign-in and issue a session cookie.",
    params(Origin),
    request_body(content = Callback, content_type = "application/json"),
    responses(
        (status = 200, description = "Successful operation.", body = SessionIssuedView, content_type = "application/json",
            headers(
                ("Cache-Control" = inline(NoStore)),
                ("Set-Cookie" = String),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::GOOGLE_AUTH_INVALID,
        reasons::GOOGLE_EMAIL_UNVERIFIED,
        reasons::GOOGLE_IDENTITY_CONFLICT,
        reasons::INTERNAL_ERROR,
        reasons::OPERATION_UNAVAILABLE,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::SIGN_UPS_CLOSED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn verify_google_sign_in() {}
