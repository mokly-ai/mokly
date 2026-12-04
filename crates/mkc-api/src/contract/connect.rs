//! Public contract for exchanging a branch sandbox's code.

#![expect(
    dead_code,
    reason = "The contract stub registers the deferred exchange route."
)]

use utoipa::OpenApi;

use crate::connect::input::ExchangeRequest;
use crate::connect::views::LinkGrant;

use super::error::Error;
use super::parameter_schemas::PositiveInteger;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(paths(exchange))]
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
)]
fn exchange() {}
