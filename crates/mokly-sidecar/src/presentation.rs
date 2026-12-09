//! Preserve runtime categories without exposing nested library error prefixes.
//!
//! Each diagnostic gives Mokly's words as fixed parts and each value, such as a
//! version, a deadline, the text of the sidecar's JavaScript side, or the
//! PostCSS phase summary, as input parts.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::error::{Error, FailureKind, RemoteCode, RequestCode};

impl Error {
    /// Expected terminal data, absent for an unhandled infrastructure failure.
    pub fn diagnostic(&self) -> Option<RuntimeDiagnostic> {
        let (code, message) = match self {
            Self::Postcss { source } => return Some(source.diagnostic()),
            Self::Unavailable { part } => (
                RuntimeCode::Unavailable,
                MessageText::new()
                    .input(part)
                    .fixed(fixed!(" is unavailable")),
            ),
            Self::Version { expected, actual } => (
                RuntimeCode::Version,
                MessageText::from(fixed!("expected "))
                    .input(expected)
                    .fixed(fixed!(", received "))
                    .input(actual),
            ),
            Self::Protocol(source) => (RuntimeCode::Protocol, MessageText::new().input(source)),
            Self::Cancelled => (
                RuntimeCode::Cancelled,
                MessageText::from(fixed!("build cancelled")),
            ),
            Self::Crashed => (
                RuntimeCode::Render,
                MessageText::from(fixed!("sidecar exited during a request")),
            ),
            Self::RequestTimeout {
                call,
                deadline_ms,
                phase,
            } => {
                let message = call
                    .text()
                    .fixed(fixed!(" exceeded "))
                    .input(deadline_ms)
                    .fixed(fixed!("ms"));
                (
                    RuntimeCode::Timeout,
                    match phase {
                        Some(phase) => message.fixed(fixed!("; ")).input(phase),
                        None => message,
                    },
                )
            }
            Self::Timeout { deadline_ms, .. } => (
                RuntimeCode::Timeout,
                MessageText::from(fixed!("request exceeded "))
                    .input(deadline_ms)
                    .fixed(fixed!("ms")),
            ),
            Self::RequestCrashed { kind, call } => (
                match kind {
                    FailureKind::Bundle => RuntimeCode::Bundle,
                    FailureKind::Render => RuntimeCode::Render,
                },
                MessageText::from(fixed!("sidecar exited twice during ")).append(call.text()),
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
