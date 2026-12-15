//! Public publication failure codes.

use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "kebab-case")]
pub enum PublicationFailureView {
    InvalidBundle,
    UnsupportedVersion,
    TooLarge,
    Unauthorized,
    Internal,
    Expired,
    Superseded,
}
