//! Client-facing refusals with the wording of their operation, and those of attachment uploads.

use rpc_error::RpcError;
use thiserror::Error;

use crate::error::ApiError;
use crate::feedback_error::FeedbackError;
use crate::operation::Operation;
use crate::upload_error::UploadError;

impl Operation {
    /// Convert an API error to the wire error for this operation.
    pub fn rpc_error(self, error: ApiError) -> RpcError {
        match (self, error) {
            (Self::UploadAgentAttachment, ApiError::PayloadTooLarge) => {
                AttachmentUploadError::TooLarge.into()
            }
            (Self::UploadAgentAttachment, ApiError::Upload(UploadError::Timeout)) => {
                AttachmentUploadError::Timeout.into()
            }
            (Self::UploadAgentAttachment, ApiError::Upload(UploadError::Unavailable)) => {
                AttachmentUploadError::Unavailable.into()
            }
            (Self::SendFeedback, ApiError::RateLimited(_)) => FeedbackError::RateLimited.into(),
            (Self::SendFeedback, ApiError::PayloadTooLarge) => FeedbackError::TooLarge.into(),
            (_, error) => error.into(),
        }
    }
}

#[derive(Debug, Error, rpc_error::RpcError)]
enum AttachmentUploadError {
    #[error("[mkc-api-contract/attachment_upload_error] too large")]
    #[rpc_error(
        code = "payload-too-large",
        reason = "payload-too-large",
        severity = "warn",
        message = "Choose a file of 64 MB or less."
    )]
    TooLarge,
    #[error("[mkc-api-contract/attachment_upload_error] timeout")]
    #[rpc_error(
        code = "deadline-exceeded",
        reason = "upload-timeout",
        severity = "warn",
        message = "Try the upload again."
    )]
    Timeout,
    #[error("[mkc-api-contract/attachment_upload_error] unavailable")]
    #[rpc_error(
        code = "unavailable",
        reason = "upload-unavailable",
        message = "Try the upload again shortly."
    )]
    Unavailable,
}
