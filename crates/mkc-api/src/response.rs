//! Successful replies and rendering through the upstream RPC error adapter.

use axum::Json;
use axum::http::{HeaderValue, StatusCode, header};
use axum::response::{IntoResponse, Response};
use rpc_error::{ErrorCode, RpcError, RpcErrorLog};

use crate::error::{ApiError, ApiErrorResultExt, Result};
use crate::payload::{Payload, Reply};

pub(crate) fn render(result: Result<Reply>) -> Response {
    match result.and_then(success) {
        Ok(response) => response,
        Err(error) => failure(error),
    }
}

/// Give the HTTP status of a reason, with the standard status of its code as the default.
pub(crate) fn reason_status(reason: &str, code: ErrorCode) -> StatusCode {
    match reason {
        "connect-unsupported-version" | "upload-unsupported-version" => {
            StatusCode::UPGRADE_REQUIRED
        }
        "upload-timeout" => StatusCode::REQUEST_TIMEOUT,
        "upload-expired" => StatusCode::GONE,
        _ => StatusCode::from_u16(code.status_code_u16())
            .unwrap_or(StatusCode::INTERNAL_SERVER_ERROR),
    }
}

/// Render a failure as an `rpc-error` envelope with its REST status.
pub(crate) fn failure(error: ApiError) -> Response {
    let retry = match &error {
        ApiError::RateLimited(seconds) => HeaderValue::from_str(&seconds.to_string()).ok(),
        _ => None,
    };
    let rpc = RpcError::from(error);
    let status = reason_status(rpc.reason(), rpc.code());
    let mut response = rpc.into_response();
    *response.status_mut() = status;
    if let Some(record) = response.extensions_mut().get_mut::<RpcErrorLog>() {
        record.status = status.as_u16();
    }
    if let Some(retry) = retry {
        response.headers_mut().insert(header::RETRY_AFTER, retry);
    }
    response
}

fn success(reply: Reply) -> Result<Response> {
    let status = StatusCode::from_u16(reply.status).context("render status")?;
    let mut response = if matches!(reply.payload, Payload::Empty) {
        status.into_response()
    } else {
        (status, Json(reply.payload)).into_response()
    };
    if let Some(cookie) = reply.cookie {
        response.headers_mut().insert(
            header::SET_COOKIE,
            HeaderValue::from_str(&cookie).context("render session cookie")?,
        );
    }
    Ok(response)
}
