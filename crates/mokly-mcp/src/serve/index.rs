//! Decode the catalogue index of serve as the viewer does.

use mokly_model::bounded_json;
use mokly_model::public_index::CatalogueReadModel;
use mokly_model::versions::CATALOGUE_INDEX;
use serde_json::Value;
use thiserror::Error;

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

/// Decode an index body. The version must be the index version of this build.
/// Unknown fields are ignored, because the serve of a checkout can be another
/// Mokly release with an added field.
pub(crate) fn decode_index(body: &[u8]) -> Result<CatalogueReadModel, IndexError> {
    let value: Value = match bounded_json::from_slice(body) {
        Ok(value) => value,
        Err(source) => return Err(IndexError::Invalid { source }),
    };
    let received = value.get("schemaVersion").and_then(Value::as_u64);
    if received != Some(u64::from(CATALOGUE_INDEX)) {
        return Err(IndexError::Version { received });
    }
    match serde_json::from_value(value) {
        Ok(index) => Ok(index),
        Err(source) => Err(IndexError::Invalid { source }),
    }
}

fn version(received: &Option<u64>) -> String {
    received.map_or_else(|| "none".into(), |number| number.to_string())
}
