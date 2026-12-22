//! Metadata shared by the upload answer and the attachments of a message.

use serde::Serialize;
use utoipa::ToSchema;
use uuid::Uuid;

/// The metadata of one uploaded file.
#[derive(Debug, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = AgentAttachment)]
pub struct AgentAttachmentView {
    /// A new ID for each upload.
    pub attachment_id: Uuid,
    /// The file name after cleaning, or `attachment` when no usable name was given.
    pub name: String,
    /// The media type that the API found from the file bytes.
    pub media_type: AgentAttachmentMediaType,
    /// The number of bytes in the file.
    #[schema(maximum = 64_000_000)]
    pub size_bytes: u64,
}

/// A media type that the API can assign to an attachment.
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
pub enum AgentAttachmentMediaType {
    /// PNG image.
    #[serde(rename = "image/png")]
    Png,
    /// JPEG image.
    #[serde(rename = "image/jpeg")]
    Jpeg,
    /// GIF image.
    #[serde(rename = "image/gif")]
    Gif,
    /// WebP image.
    #[serde(rename = "image/webp")]
    Webp,
    /// UTF-8 text without a NUL byte.
    #[serde(rename = "text/plain; charset=utf-8")]
    PlainText,
    /// Any other file.
    #[serde(rename = "application/octet-stream")]
    Binary,
}
