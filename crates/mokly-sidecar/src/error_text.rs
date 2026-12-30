//! The text of each sidecar failure: the crate tag and Mokly's words as fixed
//! parts, and each value, such as a source, a version, a deadline, a frame
//! limit, or the text of the sidecar child process, of a parser, or of the
//! system, as input parts. `Display` writes the same text, so each tag and
//! each sentence has one copy. The runtime diagnostic of a failure whose
//! words are the same takes its sentence from [`Error::sentence`].

use std::fmt::{self, Display, Formatter};

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::error::{Error, FailureKind, InternalError, ProtocolError, RemoteCode, RequestCode};
use crate::postcss_failure::POSTCSS_TAG;

impl Error {
    /// The text of the failure, as `Display` writes it: the crate tag and
    /// Mokly's words are fixed. Each source, version, deadline, and frame
    /// limit is input, and so is the text of the sidecar child process, of a
    /// parser, and of the system. A nested sidecar failure keeps its own
    /// parts.
    pub fn text(&self) -> MessageText {
        MessageText::from(self.tag()).append(self.sentence())
    }

    /// The crate tag of the failure, with its trailing space.
    fn tag(&self) -> Fixed {
        match self {
            Self::Postcss { .. } => POSTCSS_TAG,
            Self::RequestCrashed { kind, .. } => kind.tag(),
            Self::Cancelled => fixed!("[mokly-sidecar/cancelled] "),
            Self::HeadReturnDisabled { .. } => fixed!("[mokly-sidecar/head-return-disabled] "),
            Self::Unavailable { .. } => fixed!("[mokly-sidecar/sidecar-unavailable] "),
            Self::Version { .. } => fixed!("[mokly-sidecar/sidecar-version] "),
            Self::Protocol(_) => fixed!("[mokly-sidecar/sidecar-protocol] "),
            Self::Crashed => fixed!("[mokly-sidecar/sidecar-crashed] "),
            Self::Remote { .. } => fixed!("[mokly-sidecar/remote] "),
            Self::RequestTimeout { .. } | Self::Timeout { .. } => {
                fixed!("[mokly-sidecar/render-timeout] ")
            }
            Self::Internal(_) => fixed!("[mokly-sidecar/internal] "),
        }
    }

    /// The sentence of the failure after its crate tag. The runtime
    /// diagnostic of a failure whose words are the same, such as an
    /// unavailable part or a timeout, uses it too.
    pub(crate) fn sentence(&self) -> MessageText {
        match self {
            Self::Postcss { source, .. } => source.text(),
            Self::RequestCrashed { call, .. } => {
                MessageText::from(fixed!("sidecar exited twice during ")).append(call.text())
            }
            Self::Cancelled => MessageText::from(fixed!("sidecar pool is shut down")),
            Self::HeadReturnDisabled { source } => {
                MessageText::from(fixed!("background sidecar preparation disabled: "))
                    .append(source.text())
            }
            Self::Unavailable { part } => MessageText::new()
                .input(part)
                .fixed(fixed!(" is unavailable")),
            Self::Version { expected, actual } => MessageText::from(fixed!("expected "))
                .input(expected)
                .fixed(fixed!(", received "))
                .input(actual),
            Self::Protocol(source) => source.text(),
            Self::Crashed => MessageText::from(fixed!("sidecar exited during a request")),
            Self::Remote { code, message, .. } => MessageText::from(code.as_fixed())
                .fixed(fixed!(": "))
                .input_lines(message),
            Self::RequestTimeout {
                call,
                deadline_ms,
                phase,
            } => {
                let sentence = exceeded(call.text(), *deadline_ms);
                match phase {
                    Some(phase) => sentence.fixed(fixed!("; ")).append(phase.clone()),
                    None => sentence,
                }
            }
            Self::Timeout { deadline_ms, .. } => {
                exceeded(MessageText::from(fixed!("request")), *deadline_ms)
            }
            Self::Internal(source) => source.text(),
        }
    }
}

/// The words of a request that ran past its deadline, such as
/// `request exceeded 60000ms`: the request, then the deadline as input.
fn exceeded(request: MessageText, deadline_ms: u64) -> MessageText {
    request
        .fixed(fixed!(" exceeded "))
        .input(deadline_ms)
        .fixed(fixed!("ms"))
}

/// Writes [`Error::text`].
impl Display for Error {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl FailureKind {
    /// The crate tag of a request whose process exited twice, with its
    /// trailing space.
    pub(crate) fn tag(&self) -> Fixed {
        match self {
            Self::Bundle => fixed!("[mokly-sidecar/bundle-failed] "),
            Self::Render => fixed!("[mokly-sidecar/render-failed] "),
        }
    }
}

impl ProtocolError {
    /// The text of the protocol failure, as `Display` writes it: Mokly's
    /// words are fixed, and the frame limit and the text of the JSON parser
    /// are input.
    pub(crate) fn text(&self) -> MessageText {
        match self {
            Self::Oversized { limit } => MessageText::from(fixed!("frame exceeds "))
                .input(limit)
                .fixed(fixed!(" bytes")),
            Self::Json { source } => {
                MessageText::from(fixed!("invalid JSON frame: ")).input(source)
            }
            Self::Truncated => MessageText::from(fixed!("unterminated frame at end of stream")),
            Self::Handshake => {
                MessageText::from(fixed!("hello must complete before other traffic"))
            }
        }
    }
}

/// Writes [`ProtocolError::text`].
impl Display for ProtocolError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}

impl RemoteCode {
    /// The code of the remote failure, as fixed text of a message.
    pub(crate) fn as_fixed(self) -> Fixed {
        match self {
            Self::Request(code) => code.as_fixed(),
            Self::Definition(code) => code.as_fixed(),
        }
    }
}

impl RequestCode {
    /// The exact kebab-case code, as fixed text of a message.
    pub(crate) fn as_fixed(self) -> Fixed {
        match self {
            Self::BundleFailed => fixed!("bundle-failed"),
            Self::RenderFailed => fixed!("render-failed"),
            Self::SidecarProtocol => fixed!("sidecar-protocol"),
            Self::FreshWorkerRequired => fixed!("fresh-worker-required"),
        }
    }
}

/// Writes [`RequestCode::as_fixed`].
impl Display for RequestCode {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(self.as_fixed().as_str())
    }
}

impl InternalError {
    /// The text of the transport failure, as `Display` writes it: Mokly's
    /// words are fixed, and the text of the system and of `mokly-platform`
    /// is input.
    pub(crate) fn text(&self) -> MessageText {
        match self {
            Self::Io { source } => {
                MessageText::from(fixed!("transport I/O failed: ")).input(source)
            }
            Self::Platform { source } => {
                MessageText::from(fixed!("process ownership failed: ")).input(source)
            }
        }
    }
}

/// Writes [`InternalError::text`].
impl Display for InternalError {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text().joined())
    }
}
