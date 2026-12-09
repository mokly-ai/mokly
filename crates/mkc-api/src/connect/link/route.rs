//! HTTP response boundary for the public link upgrade.

use axum::extract::Request;
use axum::response::Response;

use crate::error::ApiError;
use crate::response;

use super::LinkListener;

/// Open a link socket or render the refusal in the standard API envelope.
pub async fn open(listener: &dyn LinkListener, request: Request) -> Response {
    match listener.upgrade(request).await {
        Ok(response) => response,
        Err(error) => response::failure(ApiError::from(error)),
    }
}
