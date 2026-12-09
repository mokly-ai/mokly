//! Typed Serve failures use user diagnostics and matching recovery guidance.

use std::path::Path;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_server::error::{InternalError, ServerError};

use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::{build_output, changes_diagnostics, static_errors};

const METADATA_TOO_LARGE: Fixed = fixed!("Comparison data exceeds the 64 MiB limit.");

/// A fixed Serve snapshot needs an explicit restart after its asset source changes.
pub fn snapshot_asset_changed(style: &Style, path: &Path, redactor: &Redactor) -> SafeText {
    let message = Message::new()
        .fixed(fixed!("Source changed during delivery: "))
        .input(path.display())
        .fixed(fixed!("."));
    style.error_with_recovery(
        Code::BuildInvalid,
        message,
        fixed!("Restart Serve or use watching."),
        redactor,
    )
}

/// Format a server failure without library-specific error wrappers.
pub fn failure(style: &Style, error: &ServerError, redactor: &Redactor) -> SafeText {
    let (code, message) = match error {
        ServerError::Render { source } => {
            return build_output::render_diagnostics(style, source, redactor);
        }
        ServerError::FrameProbe { source } => (
            Code::BuildInvalid,
            static_errors::detail(source, LineFeeds::Escape),
        ),
        ServerError::InvalidAssets => (
            Code::ViewerUnavailable,
            fixed!("The matching viewer assets are missing or invalid.").into(),
        ),
        ServerError::PreviewCapacity => (
            Code::BuildInvalid,
            fixed!("Temporary preview capacity is full. Try again shortly.").into(),
        ),
        ServerError::Deadline => (
            Code::BuildInvalid,
            fixed!("The temporary render exceeded its ten-second deadline.").into(),
        ),
        ServerError::PreviewResource => (
            Code::BuildInvalid,
            fixed!("A preview resource is no longer available. Retry the render.").into(),
        ),
        ServerError::Bind { port, source } => (
            Code::ServerFailed,
            Message::new()
                .fixed(fixed!("Could not listen on 127.0.0.1 starting at port "))
                .computed(*port)
                .fixed(fixed!(": "))
                .input(source),
        ),
        ServerError::ChangesUnavailable => (
            Code::BuildInvalid,
            fixed!("Changes evidence is not ready. Try again.").into(),
        ),
        ServerError::ChangesReplaced => (
            Code::BuildInvalid,
            fixed!("Comparison inputs were replaced. Try again.").into(),
        ),
        ServerError::ComparisonCapacity => (
            Code::BuildInvalid,
            fixed!("Comparison capacity is full. Try again shortly.").into(),
        ),
        ServerError::ComparisonMetadataTooLarge => (Code::BuildInvalid, METADATA_TOO_LARGE.into()),
        ServerError::Comparison { source } => {
            return changes_diagnostics::failure(style, source, Message::new(), redactor);
        }
        ServerError::Internal(source) => (Code::ServerFailed, internal(source)),
    };
    style.error(code, message, redactor)
}

fn internal(error: &InternalError) -> Message {
    match error {
        InternalError::MissingDocument { route } => Message::new()
            .fixed(fixed!("Serve could not read the rendered document "))
            .input(route)
            .fixed(fixed!(". Restart Serve.")),
        InternalError::CanonicalDetailIdentity => {
            fixed!("Serve could not publish catalogue data. Restart Serve.").into()
        }
        InternalError::Provider { source } => Message::new().input(source),
        InternalError::Io { source } => Message::new().input(source),
        InternalError::Json { source } => Message::new().input(source),
        InternalError::Task { .. } => {
            fixed!("A server worker did not finish. Restart Serve.").into()
        }
        InternalError::EntityTag { .. } => {
            fixed!("Serve could not tag a resource. Restart Serve.").into()
        }
    }
}

#[cfg(test)]
#[path = "_tests_/serve_errors_tests.rs"]
mod serve_errors_tests;

/// Retain the base diagnostic and keep scripts recovery out of rich status reasons.
pub fn changes_reason(error: &ServerError, mode: Mode) -> Message {
    match error {
        ServerError::ComparisonMetadataTooLarge => METADATA_TOO_LARGE.into(),
        ServerError::Comparison { source } => changes_diagnostics::failure_detail(source, mode),
        _ => Message::new().input(error),
    }
}
