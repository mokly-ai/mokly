//! Preserve runtime categories without exposing nested library error prefixes.
//!
//! Each diagnostic gives Mokly's words as fixed parts and each value, such as a
//! version, a deadline, the text of the sidecar's JavaScript side, or a
//! duration of the PostCSS phase summary, as input parts. When the words of a
//! diagnostic are the sentence of its error without the crate tag, the
//! diagnostic takes that sentence from `Error::sentence`, so the sentence has
//! one copy.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::error::{Error, FailureKind, RemoteCode, RequestCode};

impl Error {
    /// Expected terminal data, absent for an unhandled infrastructure failure.
    pub fn diagnostic(&self) -> Option<RuntimeDiagnostic> {
        let (code, message) = match self {
            Self::Postcss { source } => return Some(source.diagnostic()),
            Self::Unavailable { .. } => (RuntimeCode::Unavailable, self.sentence()),
            Self::Version { .. } => (RuntimeCode::Version, self.sentence()),
            Self::Protocol(_) => (RuntimeCode::Protocol, self.sentence()),
            Self::Cancelled => (
                RuntimeCode::Cancelled,
                MessageText::from(fixed!("build cancelled")),
            ),
            Self::Crashed => (RuntimeCode::Render, self.sentence()),
            Self::RequestTimeout { .. } | Self::Timeout { .. } => {
                (RuntimeCode::Timeout, self.sentence())
            }
            Self::RequestCrashed { kind, .. } => (
                match kind {
                    FailureKind::Bundle => RuntimeCode::Bundle,
                    FailureKind::Render => RuntimeCode::Render,
                },
                self.sentence(),
            ),
            Self::Remote { code, message } => (
                match code {
                    RemoteCode::Request(RequestCode::BundleFailed) => RuntimeCode::Bundle,
                    RemoteCode::Request(RequestCode::RenderFailed) => RuntimeCode::Render,
                    RemoteCode::Request(RequestCode::SidecarProtocol) => RuntimeCode::Protocol,
                    RemoteCode::Request(RequestCode::FreshWorkerRequired) => return None,
                    RemoteCode::Definition(_) => RuntimeCode::Build,
                },
                match code {
                    RemoteCode::Definition(code) => MessageText::from(fixed!("[mokly/"))
                        .fixed(code.as_fixed())
                        .fixed(fixed!("] "))
                        .input(message),
                    _ => MessageText::new().input(message),
                },
            ),
            Self::HeadReturnDisabled { .. } | Self::Internal(_) => return None,
        };
        Some(RuntimeDiagnostic { code, message })
    }
}
