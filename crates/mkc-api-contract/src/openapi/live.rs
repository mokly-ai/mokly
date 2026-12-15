//! The project WebSocket operation and its message components.

#![expect(
    dead_code,
    reason = "The WebSocket handler serves the documented operation."
)]

use mkc_live_interface::messages::{ClientEvent, ServerMessage};
use utoipa::OpenApi;

use super::error::Error;
use super::reasons;
use super::responses::ErrorResponse;

#[derive(OpenApi)]
#[openapi(
    paths(open_live_channel),
    components(schemas(ServerMessage, ClientEvent))
)]
pub(super) struct Doc;

#[utoipa::path(
    get,
    path = "/v1/live/projects/{projectId}",
    operation_id = "openLiveChannel",
    tag = "Workspace",
    summary = "Open a WebSocket for a project member or an authorized project key.",
    params(
        ("projectId" = String, Path, format = "uuid"),
        ("Origin" = Option<String>, Header, format = "uri", nullable = false,
            description = "Required with a session cookie. Use the configured app origin or mokly-app://desktop when the API admits the desktop app."),
    ),
    responses(
        (status = 101, description = "Switching Protocols. The WebSocket sends ServerMessage objects in text frames.",
            headers(("Sec-WebSocket-Protocol" = String, description = "mokly.live.v1 when the client offers it."))),
        (status = "4XX", response = ErrorResponse),
        (status = "5XX", response = ErrorResponse),
        (status = 503, description = "The live relay has yet to subscribe.", body = Error, content_type = "application/json"),
    ),
    security(("session" = []), ("liveBearer" = [])),
    extensions(("x-reasons" = json!([
        reasons::CSRF_REJECTED,
        reasons::INTERNAL_ERROR,
        reasons::NOT_FOUND,
        reasons::OPERATION_UNAVAILABLE,
        reasons::SCOPE_MISSING,
        reasons::SESSION_EXPIRED,
        reasons::UNAUTHENTICATED,
        reasons::VALIDATION_FAILED,
    ])))
)]
fn open_live_channel() {}
