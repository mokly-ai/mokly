//! The lifecycle state of a publication, shared by the store and the API contract.

use serde::{Deserialize, Serialize};

/// Monotonic lifecycle state.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PublicationState {
    /// Receiving and decoding a bounded request.
    Uploading,
    /// Envelope identity authorized; content validation and storage may be unfinished.
    Validating,
    /// Complete immutable catalogue available for serving.
    Ready,
    /// Terminal failed attempt; files cannot be served.
    Failed,
    /// Retention removed the catalogue; immutable history remains.
    Expired,
}

impl PublicationState {
    /// Stable database representation.
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Uploading => "uploading",
            Self::Validating => "validating",
            Self::Ready => "ready",
            Self::Failed => "failed",
            Self::Expired => "expired",
        }
    }
}
