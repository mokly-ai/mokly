//! Decode the build state of serve after checking its format version.

use mokly_model::bounded_json;
use mokly_model::build_state::BuildStateV1;
use mokly_model::versions::BUILD_STATE;
use serde_json::Value;
use thiserror::Error;

use super::version;

/// Why the server cannot read the build state that serve gave.
#[derive(Debug, Error)]
pub(crate) enum BuildStateError {
    /// The build state has another format version, or none.
    #[error("[mokly-mcp/serve] the build state has version {}", version(.received))]
    Version { received: Option<u64> },
    /// The body is invalid JSON or does not have the build state shape.
    #[error("[mokly-mcp/serve] the build state cannot be read")]
    Invalid { source: serde_json::Error },
}

impl BuildStateError {
    /// The text of the tool error.
    pub(crate) fn message(&self) -> String {
        match self {
            Self::Version { received } => format!(
                "Serve gives build state version {}; this Mokly reads version {BUILD_STATE}.",
                version(received)
            ),
            Self::Invalid { source } => {
                format!("Serve gave a build state that this Mokly cannot read: {source}.")
            }
        }
    }
}

/// Decode the response. Check the version before reading the fields, and
/// let the model ignore fields from a later release.
pub(crate) fn decode_build_state(body: &[u8]) -> Result<BuildStateV1, BuildStateError> {
    let value: Value = match bounded_json::from_slice(body) {
        Ok(value) => value,
        Err(source) => return Err(BuildStateError::Invalid { source }),
    };
    let received = value.get("schemaVersion").and_then(Value::as_u64);
    if received != Some(u64::from(BUILD_STATE)) {
        return Err(BuildStateError::Version { received });
    }
    match serde_json::from_value(value) {
        Ok(state) => Ok(state),
        Err(source) => Err(BuildStateError::Invalid { source }),
    }
}
