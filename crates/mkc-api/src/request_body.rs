//! Bounded request bodies and the content type of each command.

use std::error::Error;

use axum::body::{Body, Bytes, to_bytes};
use axum::http::HeaderMap;
use http_body_util::LengthLimitError;

use crate::error::{ApiError, Result};
use crate::oauth_form::FORM_CONTENT_TYPE;
use crate::operation::Operation;
use crate::request_headers;

pub(crate) async fn read(operation: Operation, headers: &HeaderMap, body: Body) -> Result<Bytes> {
    let bytes = match to_bytes(body, operation.body_limit()).await {
        Ok(bytes) => bytes,
        Err(error) => return Err(body_error(error)),
    };
    let media_type = request_headers::text(headers, "content-type")
        .and_then(|value| value.split(';').next())
        .map(str::trim);
    if operation.oauth_form() {
        if !media_type.is_some_and(|value| value.eq_ignore_ascii_case(FORM_CONTENT_TYPE)) {
            return Err(ApiError::ValidationFailed);
        }
    } else if !bytes.is_empty() && media_type != Some("application/json") {
        if operation == Operation::IssueOAuthAuthorization {
            return Ok(Bytes::new());
        }
        return Err(ApiError::ValidationFailed);
    }
    Ok(bytes)
}

pub(crate) fn body_error(error: axum::Error) -> ApiError {
    if error
        .source()
        .is_some_and(|source| source.is::<LengthLimitError>())
    {
        ApiError::PayloadTooLarge
    } else {
        ApiError::ValidationFailed
    }
}
