//! Decode the catalogue index of serve as the viewer does.

use mokly_model::public_index::CatalogueReadModel;
use mokly_model::readers::{self, ReadError};
use mokly_model::versions::CATALOGUE_INDEX;
use serde::de::Error as _;
use thiserror::Error;

use super::version;

/// Why the server cannot read the index that serve gave.
#[derive(Debug, Error)]
pub enum IndexError {
    /// The index has another format version, or none.
    #[error("[mokly-mcp/serve] the catalogue index has version {}", version(.received))]
    Version {
        /// The version that the index gives, when it gives a whole number.
        received: Option<u64>,
    },
    /// The index is not JSON, or it does not have the index shape.
    #[error("[mokly-mcp/serve] the catalogue index cannot be read")]
    Invalid {
        /// The decoding error.
        source: serde_json::Error,
    },
}

impl IndexError {
    /// The text of the tool error.
    pub fn message(&self) -> String {
        match self {
            Self::Version { received } => format!(
                "Serve gives catalogue index version {}; this Mokly reads version {CATALOGUE_INDEX}.",
                version(received)
            ),
            Self::Invalid { source } => {
                format!("Serve gave an index that this Mokly cannot read: {source}.")
            }
        }
    }
}

/// Decode an index body after the version gate of the model readers.
/// Unknown fields are ignored, because the serve of a checkout can be another
/// Mokly release with an added field.
pub(crate) fn decode_index(body: &[u8]) -> Result<CatalogueReadModel, IndexError> {
    let value = match readers::index_value(body) {
        Ok(value) => value,
        Err(ReadError::Version { received, .. }) => return Err(IndexError::Version { received }),
        Err(ReadError::Invalid { source, .. }) => return Err(IndexError::Invalid { source }),
        Err(ReadError::Contract { message, .. }) => {
            return Err(IndexError::Invalid {
                source: serde_json::Error::custom(message),
            });
        }
    };
    match serde_json::from_value(value) {
        Ok(index) => Ok(index),
        Err(source) => Err(IndexError::Invalid { source }),
    }
}
