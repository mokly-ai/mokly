//! Request body reads of the API router.

use std::error::Error;

use axum::body::{Body, to_bytes};
use http_body_util::LengthLimitError;

use crate::error::{ApiError, Result};

/// Map a body read failure: a passed size limit, or an unreadable body.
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

/// Read a JSON request body within `limit`; a non-empty body needs a JSON
/// content type.
pub(crate) async fn json_body(
    body: Body,
    limit: usize,
    content_type: Option<String>,
) -> Result<Vec<u8>> {
    let bytes = match to_bytes(body, limit).await {
        Ok(bytes) => bytes,
        Err(error) => return Err(body_error(error)),
    };
    if !bytes.is_empty()
        && !content_type.is_some_and(|value| {
            value
                .split(';')
                .next()
                .is_some_and(|value| value.trim() == "application/json")
        })
    {
        return Err(ApiError::ValidationFailed);
    }
    Ok(bytes.to_vec())
}
