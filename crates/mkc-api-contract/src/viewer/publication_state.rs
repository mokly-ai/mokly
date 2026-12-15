//! Public publication lifecycle values.

use mkc_domain::publication::PublicationState;
use serde::Serialize;
use utoipa::ToSchema;

#[expect(missing_docs, reason = "doc comments become OpenAPI descriptions")]
#[derive(Clone, Copy, Debug, Serialize, ToSchema)]
#[serde(rename_all = "lowercase")]
pub enum PublicationStateView {
    Uploading,
    Validating,
    Ready,
    Failed,
    Expired,
}

impl From<PublicationState> for PublicationStateView {
    fn from(value: PublicationState) -> Self {
        match value {
            PublicationState::Uploading => Self::Uploading,
            PublicationState::Validating => Self::Validating,
            PublicationState::Ready => Self::Ready,
            PublicationState::Failed => Self::Failed,
            PublicationState::Expired => Self::Expired,
        }
    }
}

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

#[cfg(test)]
#[path = "_tests_/publication_state_tests.rs"]
mod tests;
