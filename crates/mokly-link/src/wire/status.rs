//! Line-delimited machine status updates.

use bytes::Bytes;
use serde::Serialize;
use thiserror::Error;

use crate::limits::STATUS_LINE_BYTES;

use super::fields::{FieldError, Fields};
use super::{Branch, CliVersion};

#[cfg(test)]
#[path = "_tests_/status_tests.rs"]
mod status_tests;

/// One machine status update.
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum StatusLine {
    /// The state of the serve process.
    Serve(ServeState),
    /// The branch, absent when detached or outside the wire grammar.
    Branch(Option<Branch>),
    /// The machine is closing the link.
    Goodbye,
}

/// The current state of the serve process.
#[derive(Clone, Debug, Eq, PartialEq, Serialize)]
#[serde(tag = "state", rename_all = "camelCase")]
pub enum ServeState {
    /// The serve process is starting.
    Starting,
    /// The serve process is ready for screen requests.
    Ready {
        /// The source of the serving executable.
        source: ServeSource,
        /// Its exact SemVer.
        version: CliVersion,
    },
    /// The serve process stopped and the machine plans to start it again.
    Stopped {
        /// Seconds before the next attempt.
        #[serde(rename = "retryInSeconds")]
        retry_in_seconds: u64,
    },
}

/// The source of the serving executable.
#[derive(Clone, Copy, Debug, Eq, PartialEq, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum ServeSource {
    /// The executable from the checkout.
    Checkout,
    /// The executable that provides the connect command.
    Bundled,
}

/// Why the host cannot use a status line. The host ignores such a line.
#[derive(Clone, Copy, Debug, Eq, Error, PartialEq)]
pub enum UnusableLine {
    /// The line, LF included, passes the byte limit.
    #[error("[mokly-link/status] status line exceeds {STATUS_LINE_BYTES} bytes")]
    TooLarge,
    /// The line is not one JSON object.
    #[error("[mokly-link/status] status line is not one JSON object")]
    Malformed,
    /// A field of a known line is missing, repeated or breaks its rule.
    #[error("[mokly-link/status] status line breaks a field rule")]
    InvalidField,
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

#[derive(Serialize)]
#[serde(tag = "type", rename_all = "lowercase")]
enum WireLine<'a> {
    Serve {
        #[serde(flatten)]
        state: &'a ServeState,
    },
    Branch {
        branch: &'a Option<Branch>,
    },
    Goodbye,
}

impl StatusLine {
    /// Encode one JSON object and a terminating LF.
    pub fn encode(&self) -> Result<Bytes, StatusError> {
        let line = match self {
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

    /// Decode one line without its LF, and write no log. A line of an unknown
    /// type, or a serve line of an unknown state, gives `None`, because a newer
    /// machine can send it.
    pub(crate) fn decode(line: &[u8]) -> Result<Option<Self>, UnusableLine> {
        let Ok(fields) = serde_json::from_slice::<Fields<'_>>(line) else {
            return Err(UnusableLine::Malformed);
        };
        match decode_line(&fields) {
            Ok(line) => Ok(line),
            Err(_) => Err(UnusableLine::InvalidField),
        }
    }
}

fn decode_line(fields: &Fields<'_>) -> Result<Option<StatusLine>, FieldError> {
    Ok(match fields.decode::<String>("type")?.as_str() {
        "serve" => decode_serve(fields)?.map(StatusLine::Serve),
        "branch" => {
            let value: Option<String> = fields.decode("branch")?;
            let Ok(branch) = value.map(Branch::new).transpose() else {
                return Err(FieldError::Invalid);
            };
            Some(StatusLine::Branch(branch))
        }
        "goodbye" => Some(StatusLine::Goodbye),
        _ => None,
    })
}

fn decode_serve(fields: &Fields<'_>) -> Result<Option<ServeState>, FieldError> {
    Ok(match fields.decode::<String>("state")?.as_str() {
        "starting" => Some(ServeState::Starting),
        "ready" => {
            let source = match fields.decode::<String>("source")?.as_str() {
                "checkout" => ServeSource::Checkout,
                "bundled" => ServeSource::Bundled,
                _ => return Err(FieldError::Invalid),
            };
            let value: String = fields.decode("version")?;
            let Ok(version) = CliVersion::new(value) else {
                return Err(FieldError::Invalid);
            };
            Some(ServeState::Ready { source, version })
        }
        "stopped" => Some(ServeState::Stopped {
            retry_in_seconds: fields.decode("retryInSeconds")?,
        }),
        _ => None,
    })
}
