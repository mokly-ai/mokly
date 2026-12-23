//! Decode the detail file of an entry's family as the viewer reads it.

use mokly_model::detail_read::DetailFileRead;
use mokly_model::readers::{self, ReadError};
use mokly_model::versions::ENTRY_DETAIL;
use thiserror::Error;

use super::version;

/// Why the server cannot read the detail file that serve gave.
#[derive(Debug, Error)]
pub enum DetailError {
    /// The file has another format version, or none.
    #[error("[mokly-mcp/serve] the detail file has version {}", version(.received))]
    Version {
        /// The version that the file gives, when it gives a whole number.
        received: Option<u64>,
    },
    /// The file is not JSON, or it does not have the detail shape.
    #[error("[mokly-mcp/serve] the detail file of {path} cannot be read")]
    Invalid {
        /// The entry path of the call.
        path: String,
        /// The decoding error.
        source: ReadError,
    },
}

impl DetailError {
    /// The text of the tool error.
    pub fn message(&self) -> String {
        match self {
            Self::Version { received } => format!(
                "Serve gives entry detail version {}; this Mokly reads version {ENTRY_DETAIL}.",
                version(received)
            ),
            Self::Invalid { path, source } => {
                format!("Serve gave details of {path} that this Mokly cannot read: {source}.")
            }
        }
    }
}

/// Decode a detail body for the call about `path`. Unknown fields are
/// ignored, as in the index, because the serve of a checkout can be another
/// Mokly release with an added field.
pub(crate) fn decode_detail(body: &[u8], path: &str) -> Result<DetailFileRead, DetailError> {
    let invalid = |source| DetailError::Invalid {
        path: path.to_owned(),
        source,
    };
    let text = String::from_utf8_lossy(body);
    match readers::detail_lenient(&text) {
        Ok(file) => Ok(file),
        Err(ReadError::Version { received, .. }) => Err(DetailError::Version { received }),
        Err(source) => Err(invalid(source)),
    }
}
