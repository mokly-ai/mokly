//! The answers of the Git credential route, in the gateway's own forms.
//!
//! A token answer is `200` with `{"token": ...}` and `Cache-Control:
//! no-store`. A turn with no grant gets `204`. The refusals repeat the
//! gateway's bodies: `401 turn_token_invalid`, `403 request_refused` and
//! `403 login_unavailable`.

use axum::Json;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use mkc_github_interface::credentials::Secret;
use serde::Serialize;

/// The body of a token answer.
#[derive(Serialize)]
struct Grant<'a> {
    token: &'a str,
}

/// The body of a refusal.
#[derive(Serialize)]
struct Refusal {
    r#type: &'static str,
    error: Problem,
}

/// The problem of a refusal.
#[derive(Serialize)]
struct Problem {
    r#type: &'static str,
    code: &'static str,
    message: &'static str,
}

/// `200` with the turn's scoped token, which no cache may keep.
pub(super) fn token(token: &Secret) -> Response {
    let mut response = Json(Grant {
        token: token.expose(),
    })
    .into_response();
    response
        .headers_mut()
        .insert(header::CACHE_CONTROL, HeaderValue::from_static("no-store"));
    response
}

/// `204`: the turn has no grant, so Git gets no credential.
pub(super) fn no_grant() -> Response {
    StatusCode::NO_CONTENT.into_response()
}

/// `401 turn_token_invalid`: the bearer token names no running turn.
pub(super) fn invalid_turn() -> Response {
    refusal(
        StatusCode::UNAUTHORIZED,
        "authentication_error",
        "turn_token_invalid",
        "The turn token is invalid.",
    )
}

/// `403 request_refused`: the turn runs on Mokly credits that are spent, the
/// answer of the gateway's start hook to such a turn.
pub(super) fn request_refused() -> Response {
    refusal(
        StatusCode::FORBIDDEN,
        "permission_error",
        "request_refused",
        "The turn may not start this request.",
    )
}

/// `403 login_unavailable`: the route makes no token for the turn.
pub(super) fn login_unavailable() -> Response {
    refusal(
        StatusCode::FORBIDDEN,
        "permission_error",
        "login_unavailable",
        "The login is unavailable.",
    )
}

fn refusal(
    status: StatusCode,
    kind: &'static str,
    code: &'static str,
    message: &'static str,
) -> Response {
    let body = Refusal {
        r#type: "error",
        error: Problem {
            r#type: kind,
            code,
            message,
        },
    };
    (status, Json(body)).into_response()
}
