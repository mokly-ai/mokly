//! Typed Serve failures use user diagnostics and matching recovery guidance.

use std::path::Path;

use mokly_server::error::{InternalError, ServerError};

use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;
use crate::{build_output, changes_diagnostics, static_errors};

const METADATA_TOO_LARGE: &str = "Comparison data exceeds the 64 MiB limit.";

/// A fixed Serve snapshot needs an explicit restart after its asset source changes.
pub fn snapshot_asset_changed(style: &Style, path: &Path, redactor: &Redactor) -> String {
    style.error_with_recovery(
        Code::BuildInvalid,
        &format!("Source changed during delivery: {}.", path.display()),
        "Restart Serve or use watching.",
        redactor,
    )
}

/// Format a server failure without library-specific error wrappers.
pub fn failure(style: &Style, error: &ServerError, redactor: &Redactor) -> String {
    let (code, message) = match error {
        ServerError::Render { source } => {
            return build_output::render_diagnostics(style, source, redactor);
        }
        ServerError::FrameProbe { source } => (Code::BuildInvalid, static_errors::detail(source)),
        ServerError::InvalidAssets => (
            Code::ViewerUnavailable,
            "The matching viewer assets are missing or invalid.".into(),
        ),
        ServerError::PreviewCapacity => (
            Code::BuildInvalid,
            "Temporary preview capacity is full. Try again shortly.".into(),
        ),
        ServerError::Deadline => (
            Code::BuildInvalid,
            "The temporary render exceeded its ten-second deadline.".into(),
        ),
        ServerError::PreviewResource => (
            Code::BuildInvalid,
            "A preview resource is no longer available. Retry the render.".into(),
        ),
        ServerError::Bind { port, source } => (
            Code::ServerFailed,
            format!("Could not listen on 127.0.0.1 starting at port {port}: {source}"),
        ),
        ServerError::ChangesUnavailable => (
            Code::BuildInvalid,
            "Changes evidence is not ready. Try again.".into(),
        ),
        ServerError::ChangesReplaced => (
            Code::BuildInvalid,
            "Comparison inputs were replaced. Try again.".into(),
        ),
        ServerError::ComparisonCapacity => (
            Code::BuildInvalid,
            "Comparison capacity is full. Try again shortly.".into(),
        ),
        ServerError::ComparisonMetadataTooLarge => (Code::BuildInvalid, METADATA_TOO_LARGE.into()),
        ServerError::Comparison { source } => {
            return changes_diagnostics::failure(style, source, "", redactor);
        }
        ServerError::Internal(source) => (Code::ServerFailed, internal(source)),
    };
    style.error(code, &message, redactor)
}

fn internal(error: &InternalError) -> String {
    match error {
        InternalError::MissingDocument { route } => {
            format!("Serve could not read the rendered document {route}. Restart Serve.")
        }
        InternalError::Detail { .. } | InternalError::MissingDetail { .. } => {
            "Serve could not publish catalogue data. Restart Serve.".into()
        }
        InternalError::Provider { source } => source.to_string(),
        InternalError::Io { source } => source.to_string(),
        InternalError::Json { source } => source.to_string(),
        InternalError::Task { .. } => "A server worker did not finish. Restart Serve.".into(),
        InternalError::EntityTag { .. } => "Serve could not tag a resource. Restart Serve.".into(),
    }
}

#[cfg(test)]
#[path = "_tests_/serve_errors_tests.rs"]
mod serve_errors_tests;

/// Retain the base diagnostic and keep scripts recovery out of rich status reasons.
pub fn changes_reason(error: &ServerError, mode: Mode) -> String {
    match error {
        ServerError::ComparisonMetadataTooLarge => METADATA_TOO_LARGE.into(),
        ServerError::Comparison { source } => changes_diagnostics::failure_detail(source, mode),
        _ => error.to_string(),
    }
}
