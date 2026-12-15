//! The plan answer of a publication upload.

use mkc_domain::blob::BlobHash;
use serde::Serialize;
use utoipa::ToSchema;

use crate::openapi::scalars::{missing_blobs, upload_version};

/// The released plan response, version 1.
#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Debug, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
#[schema(as = UploadPlan)]
pub struct PlanResponse {
    #[schema(schema_with = upload_version)]
    pub schema_version: u8,
    #[schema(inline)]
    pub upload: PlanUpload,
    /// Declared file hashes this project has not stored, in ascending order.
    #[schema(schema_with = missing_blobs)]
    pub missing: Vec<BlobHash>,
    /// Blob upload URL on the API origin; its final path segment is the literal {sha256}
    /// placeholder.
    pub blob_url: String,
    /// Completion URL on the API origin.
    #[schema(format = "uri")]
    pub complete_url: String,
    /// Encodings that Blob URLs may receive, omitted when only raw bytes are enabled.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[schema(nullable = false)]
    pub blob_encodings: Option<Vec<BlobEncoding>>,
}

/// An encoding supported for an individual Blob request.
#[derive(Debug, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum BlobEncoding {
    /// The request body is one gzip member.
    Gzip,
}

/// The attempt id and its deadline with exactly three fractional digits.
#[derive(Debug, PartialEq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct PlanUpload {
    /// Upload attempt ID, which becomes the publication ID when it is ready.
    #[schema(format = Uuid)]
    pub id: String,
    /// UTC attempt deadline with exactly three fractional digits.
    #[schema(format = DateTime)]
    pub expires_at: String,
}
