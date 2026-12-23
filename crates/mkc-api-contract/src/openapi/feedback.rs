//! The contract for sending feedback by email.

#![expect(
    dead_code,
    reason = "Contract stubs describe operations executed by the dispatcher."
)]

use utoipa::OpenApi;

use crate::feedback::SendFeedback;

use super::error::Error;
use super::parameter_schemas::PositiveInteger;
use super::parameters::{Csrf, Origin};
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(send))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/feedback",
    operation_id = "sendFeedback",
    tag = "Account",
    summary = "Email a message with its files to the Mokly team.",
    description = "Requires a user credential with `account:write`. A user can send 30 messages in 24 hours. Mokly keeps no copy of the message or its files.",
    params(Csrf, Origin),
    request_body(content = SendFeedback, content_type = "application/json"),
    responses(
        (status = 204, description = "The mail provider accepted the message."),
        (status = 429, description = "The daily limit of the user is reached.", body = Error, content_type = "application/json",
            headers(
                ("Retry-After" = inline(PositiveInteger), description = "Seconds until the user can send another message."),
            )
        ),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::RATE_LIMITED,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn send() {}
