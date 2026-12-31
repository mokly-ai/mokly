//! Typed Serve failures use user diagnostics and matching recovery guidance.

use std::path::Path;

use mokly_graph::error::GraphError;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_server::error::{InternalError, ServerError};

use crate::codes::Code;
use crate::error_blocks::{self, ErrorBlock};
use crate::output::{Mode, Style};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::{base_diagnostics, build_output, static_errors};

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
    error_blocks::text(failure_blocks(style, error, redactor))
}

/// The blocks of a failed render, as the Serve reporter prints them. Without watching,
/// a source that changed during delivery asks for a restart.
pub fn render_failure(
    style: &Style,
    error: &ServerError,
    watching: bool,
    redactor: &Redactor,
) -> Vec<ErrorBlock> {
    match error {
        ServerError::Render {
            source: GraphError::InputsChanged { path },
        } if !watching => vec![ErrorBlock {
            code: Code::BuildInvalid,
            text: snapshot_asset_changed(style, path, redactor),
        }],
        _ => failure_blocks(style, error, redactor),
    }
}

/// The server failure details, one block for each printed error.
pub fn failure_blocks(style: &Style, error: &ServerError, redactor: &Redactor) -> Vec<ErrorBlock> {
    let (code, message) = match error {
        ServerError::Render { source } => {
            return build_output::render_blocks(style, source, redactor);
        }
        ServerError::FrameProbe { source, .. } => (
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
            return base_diagnostics::serve_blocks(style, source, redactor);
        }
        ServerError::Internal(source) => (Code::ServerFailed, internal(source)),
    };
    vec![style.block(code, message, redactor)]
}

fn internal(error: &InternalError) -> Message {
    match error {
        InternalError::MissingDocument { route } => Message::new()
            .fixed(fixed!("Serve could not read the rendered document "))
            .input(route)
            .fixed(fixed!(". Restart Serve.")),
        InternalError::Detail { .. } | InternalError::MissingDetail { .. } => {
            fixed!("Serve could not publish catalogue data. Restart Serve.").into()
        }
        InternalError::LiveDocument { .. } => {
            fixed!("Serve could not prepare a live view. Restart Serve.").into()
        }
        InternalError::Provider { source } => Message::new().input(source),
        InternalError::Io { source } => Message::new().input(source),
        InternalError::Json { source } => Message::new().input(source),
        InternalError::Task { .. } | InternalError::WorkerPanicked => {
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

#[cfg(test)]
#[path = "_tests_/base_diagnostics_tests.rs"]
mod base_diagnostics_tests;

/// Retain the base diagnostic and keep scripts recovery out of rich status reasons.
pub fn changes_reason(error: &ServerError, mode: Mode) -> Message {
    match error {
        ServerError::ComparisonMetadataTooLarge => METADATA_TOO_LARGE.into(),
        ServerError::Comparison { source } => base_diagnostics::serve_reason(source, mode),
        _ => Message::new().input(error),
    }
}
