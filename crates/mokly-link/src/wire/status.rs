//! Line-delimited machine status updates.

use bytes::Bytes;
use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;
use thiserror::Error;

use crate::limits::STATUS_LINE_BYTES;

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod status_tests;

/// One machine status update.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum StatusLine {
    /// The state of the serve process.
    Serve(ServeState),
    /// The checked-out branch, or a detached checkout.
    Branch(Option<String>),
    /// The machine is closing the link.
    Goodbye,
}

/// The current state of the serve process.
#[derive(Clone, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum ServeState {
    /// The serve process is starting.
    Starting,
    /// The serve process is ready for screen requests.
    Ready {
        /// The source of the serving executable.
        source: ServeSource,
        /// Its exact SemVer.
        version: String,
    },
    /// The serve process stopped and the machine plans to start it again.
    Stopped {
        /// Seconds before the next attempt.
        #[serde(rename = "retryInSeconds")]
        retry_in_seconds: u64,
    },
}

/// The source of the serving executable.
#[derive(Clone, Copy, Debug, Deserialize, Eq, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ServeSource {
    /// The executable from the checkout.
    Checkout,
    /// The executable that provides the connect command.
    Bundled,
}

/// A status line could not be encoded.
#[derive(Debug, Error)]
pub enum StatusError {
    /// The serialized line including LF exceeds the wire limit.
    #[error("[mokly-link/status] status line exceeds {STATUS_LINE_BYTES} bytes")]
    TooLarge,
    /// JSON serialization failed.
    #[error("[mokly-link/status] could not encode status line")]
    Encoding,
}

#[derive(Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum WireLine<S, B> {
    Serve {
        #[serde(flatten)]
        state: S,
    },
    Branch {
        #[serde(
            deserialize_with = "Deserialize::deserialize",
            bound(deserialize = "B: Deserialize<'de>")
        )]
        branch: B,
    },
    Goodbye,
}

impl StatusLine {
    /// Encode one JSON object and a terminating LF.
    pub fn encode(&self) -> Result<Bytes, StatusError> {
        let line: WireLine<&ServeState, &Option<String>> = match self {
            Self::Serve(state) => WireLine::Serve { state },
            Self::Branch(branch) => WireLine::Branch { branch },
            Self::Goodbye => WireLine::Goodbye,
        };
        let Ok(mut bytes) = serde_json::to_vec(&line) else {
            return Err(StatusError::Encoding);
        };
        if bytes.len() >= STATUS_LINE_BYTES {
            return Err(StatusError::TooLarge);
        }
        bytes.push(b'\n');
        Ok(Bytes::from(bytes))
    }

    pub(crate) fn decode(line: &[u8]) -> Option<Self> {
        let Ok(raw) = serde_json::from_slice::<&RawValue>(line) else {
            tracing::warn!("invalid JSON status line");
            return None;
        };
        match serde_json::from_str(raw.get()).ok()? {
            WireLine::Serve { state } => Some(Self::Serve(state)),
            WireLine::Branch { branch } => Some(Self::Branch(branch)),
            WireLine::Goodbye => Some(Self::Goodbye),
        }
    }
}
