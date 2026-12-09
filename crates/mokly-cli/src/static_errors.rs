//! Plain product details for static failures, with typed recovery structure.

use std::path::Path;

use mokly_static::error::{Error, InternalError};
use mokly_static::frame_probe_error::FrameProbeFailure;

use crate::build::BUILD_CANCELLED;
use crate::codes::Code;
use crate::redaction::{LineFeeds, Message};

/// Static ownership and recovery failures retain export-invalid; author metadata is build-invalid.
pub fn code(error: &Error) -> Code {
    match error {
        Error::ModuleSyntax { .. }
        | Error::ModuleReference { .. }
        | Error::ModuleEncoding { .. } => Code::ViewerUnavailable,
        Error::Empty
        | Error::Cancelled
        | Error::FrameProbe {
            reason: FrameProbeFailure::Reserved { .. },
            ..
        } => Code::BuildInvalid,
        _ => Code::ExportInvalid,
    }
}

/// Render each cause once without Rust crate prefixes or Debug-quoted display paths.
///
/// Mokly's words are fixed. Paths, entry names, and the text of other crates
/// are input. `feeds` gives the layout: a block keeps the line feeds between
/// causes and in the text of other crates, and one line escapes them.
pub fn detail(error: &Error, feeds: LineFeeds) -> Message {
    let outside = |text: String| Message::new().input_with(text, feeds);
    match error {
        Error::ModuleSyntax { .. }
        | Error::ModuleReference { .. }
        | Error::ModuleEncoding { .. } => outside(without_prefixes(&error.to_string()))
            .fixed(" Build or reinstall the matching @mokly/viewer package and retry."),
        Error::Destination { path } => sentence("Unsafe output directory: ", path, "."),
        Error::Ownership { path } => sentence("Invalid export ownership inventory: ", path, "."),
        Error::Unexpected { path } => sentence("Unexpected or unsafe output entry at ", path, "."),
        Error::Reserved { .. } => Message::from(
            "Output is reserved. Confirm no writer is active and inspect its backup before recovery.",
        ),
        Error::Replaced { path } => sentence(
            "Output changed during the build: ",
            path,
            ". Retry after checking the directory.",
        ),
        Error::InputsChanged { path } => {
            sentence("Inputs changed during the build: ", path, ". Build again.")
        }
        Error::Recovery {
            primary, cleanup, ..
        } => detail(primary, feeds)
            .line_feed(feeds)
            .fixed("Recovery failed: ")
            .append(detail(cleanup, feeds)),
        Error::Installed { source, .. } => {
            Message::from("The new site is installed. Cleanup failed: ")
                .append(detail(source, feeds))
        }
        Error::Unowned { path, entries } => {
            sentence("Output is not owned by Mokly: ", path, ".").append(listed(entries, feeds))
        }
        Error::UnexpectedEntries { path, entries } => {
            sentence("Unexpected output entries in ", path, ".").append(listed(entries, feeds))
        }
        Error::FrameProbe { route, reason } => outside(route.clone())
            .fixed(": ")
            .append(outside(without_prefixes(&reason.to_string()))),
        Error::Cancelled => Message::from(BUILD_CANCELLED),
        Error::Empty => Message::from("The catalogue is empty."),
        Error::Internal(InternalError::Rename { source }) => {
            Message::from("Exclusive rename failed: ")
                .append(outside(without_prefixes(&source.to_string())))
        }
        _ => outside(without_prefixes(&error.to_string())),
    }
}

/// A sentence of fixed words around one displayed path, whose controls
/// [`display_path`] already escaped.
fn sentence(before: &'static str, path: &Path, after: &'static str) -> Message {
    Message::new()
        .fixed(before)
        .input(display_path(path))
        .fixed(after)
}

fn listed(entries: &[String], feeds: LineFeeds) -> Message {
    let mut entries = entries.to_vec();
    entries.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
    entries.dedup();
    let mut text = Message::new();
    for entry in entries.iter().take(20) {
        text = text.line_feed(feeds).fixed("  - ").input(controls(entry));
    }
    if entries.len() > 20 {
        text = text
            .line_feed(feeds)
            .fixed("  … ")
            .computed(entries.len() - 20)
            .fixed(" other entries.");
    }
    text
}

/// Remove implementation tags for display only; classification uses enum variants.
pub fn without_prefixes(text: &str) -> String {
    let mut result = String::new();
    let mut rest = text;
    while let Some(start) = rest.find("[mokly-") {
        result.push_str(&rest[..start]);
        let Some(end) = rest[start..].find("] ") else {
            result.push_str(&rest[start..]);
            return result;
        };
        rest = &rest[start + end + 2..];
    }
    result.push_str(rest);
    result
}

/// Display a path with its native separators and escaped control characters.
pub fn display_path(path: &Path) -> String {
    controls(&path.to_string_lossy())
}

fn controls(value: &str) -> String {
    value
        .chars()
        .map(|character| {
            if character.is_control() {
                format!("\\u{:04x}", u32::from(character))
            } else {
                character.to_string()
            }
        })
        .collect()
}
