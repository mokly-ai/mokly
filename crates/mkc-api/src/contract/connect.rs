//! Public contract for connect code exchange and link upgrade.

#![expect(
    dead_code,
    reason = "The connect handlers serve the documented operations."
)]

use utoipa::OpenApi;

use crate::connect::views::LinkGrant;

use super::connect_request::ExchangeRequest;
use super::error::Error;
use super::parameter_schemas::PositiveInteger;
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(exchange, open_link))]
pub(super) struct Doc;

#[utoipa::path(
    post,
    path = "/v1/connect/exchange",
    operation_id = "exchangeConnectCode",
    tag = "Connect",
    summary = "Exchange a branch sandbox's code for a link grant.",
    request_body(content = ExchangeRequest, content_type = "application/json"),
    responses(
        (status = 200, description = "Bearer token and locations for the sandbox link.", body = LinkGrant, content_type = "application/json",
            headers(("Cache-Control" = String, description = "no-store"))),
        (status = 429, description = "Persistent peer admission limit reached.", body = Error, content_type = "application/json",
            headers(("Retry-After" = inline(PositiveInteger), description = "Seconds until another attempt can be admitted."))),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(),
    extensions(("x-reasons" = json!([
        reasons::CONNECT_CODE_INVALID,
        reasons::CONNECT_UNSUPPORTED_VERSION,
        reasons::INTERNAL_ERROR,
        reasons::PAYLOAD_TOO_LARGE,
        reasons::PERMISSION_DENIED,
        reasons::RATE_LIMITED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn exchange() {}

#[utoipa::path(
    get,
    path = "/v1/connect/link",
    operation_id = "openConnectLink",
    tag = "Connect",
    summary = "Open the WebSocket for a branch sandbox link.",
    params(
        ("Upgrade" = String, Header, description = "Contains the websocket token."),
        ("Connection" = String, Header, description = "Contains the Upgrade token."),
        ("Sec-WebSocket-Version" = String, Header, description = "WebSocket version 13."),
        ("Sec-WebSocket-Key" = String, Header, description = "Base64-encoded 16-byte WebSocket key."),
    ),
    responses(
        (status = 101, description = "WebSocket open.",
            headers(
                ("Upgrade" = String, description = "websocket"),
                ("Connection" = String, description = "Upgrade"),
                ("Sec-WebSocket-Accept" = String, description = "WebSocket acceptance of the supplied key."),
            )),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
    ),
    security(("connectLinkToken" = [])),
    extensions(("x-reasons" = json!([
        reasons::CONNECT_TOKEN_INVALID,
        reasons::INTERNAL_ERROR,
        reasons::UNAVAILABLE,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn open_link() {}
