//! Plain product details for static failures, with typed recovery structure.

use std::path::Path;

use mokly_model::fixed;
use mokly_static::error::{Error, InternalError};
use mokly_static::frame_probe_error::FrameProbeFailure;

use crate::codes::Code;
use crate::redaction::{LineFeeds, Message};
use crate::tag_prefixes;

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
/// A cause prints the producer's text without its tags: Mokly's words are
/// fixed, and paths, entry names, and the text of other crates are input. The
/// one exception is an output format failure: the words of `FormatError` of
/// `mokly-model` reach the producer's text as input. A
/// cause whose path the CLI always printed escaped keeps it escaped and keeps
/// each tag in it. The CLI keeps its own sentences where they differ from the
/// producer's: a reserved output without its path, a failed recovery without
/// its retained path, the entry lists, the viewer hint, and a failed rename.
/// `feeds` gives the layout: a block keeps the line feeds between causes and
/// in the text of other crates, and one line escapes them.
pub fn detail(error: &Error, feeds: LineFeeds) -> Message {
    let producer =
        || Message::new().text_with(&tag_prefixes::without_prefixes(&error.text()), feeds);
    match error {
        Error::ModuleSyntax { .. }
        | Error::ModuleReference { .. }
        | Error::ModuleEncoding { .. } => producer().fixed(fixed!(
            " Build or reinstall the matching @mokly/viewer package and retry."
        )),
        Error::Destination { .. }
        | Error::Ownership { .. }
        | Error::Unexpected { .. }
        | Error::Replaced { .. }
        | Error::InputsChanged { .. } => escaped(error),
        Error::Reserved { .. } => Message::from(fixed!(
            "Output is reserved. Confirm no writer is active and inspect its backup before recovery."
        )),
        Error::Recovery {
            primary, cleanup, ..
        } => detail(primary, feeds)
            .line_feed(feeds)
            .fixed(fixed!("Recovery failed: "))
            .append(detail(cleanup, feeds)),
        Error::Installed { source, .. } => {
            Message::from(fixed!("The new site is installed. Cleanup failed: "))
                .append(detail(source, feeds))
        }
        Error::Unowned { entries, .. } | Error::UnexpectedEntries { entries, .. } => {
            escaped(error).append(listed(entries, feeds))
        }
        Error::FrameProbe { route, reason } => Message::new()
            .input_with(route, feeds)
            .fixed(fixed!(": "))
            .text_with(&tag_prefixes::without_prefixes(&reason.text()), feeds),
        Error::Internal(InternalError::Rename { source }) => {
            Message::from(fixed!("Exclusive rename failed: "))
                .input_with(without_prefixes(&source.to_string()), feeds)
        }
        _ => producer(),
    }
}

/// The producer's sentence of a cause whose path the CLI always printed
/// escaped, without its crate tag. It prints on one line in each layout, so a
/// line feed in the path prints as `\u000a`, and a tag in the path stays.
fn escaped(error: &Error) -> Message {
    Message::new().text(&tag_prefixes::without_leading_tag(&error.text()))
}

fn listed(entries: &[String], feeds: LineFeeds) -> Message {
    let mut entries = entries.to_vec();
    entries.sort_by(|a, b| a.encode_utf16().cmp(b.encode_utf16()));
    entries.dedup();
    let mut text = Message::new();
    for entry in entries.iter().take(20) {
        text = text
            .line_feed(feeds)
            .fixed(fixed!("  - "))
            .input(controls(entry));
    }
    if entries.len() > 20 {
        text = text
            .line_feed(feeds)
            .fixed(fixed!("  … "))
            .computed(entries.len() - 20)
            .fixed(fixed!(" other entries."));
    }
    text
}

/// Remove implementation tags for display only; classification uses enum
/// variants. The module `tag_prefixes` holds the rule.
pub fn without_prefixes(text: &str) -> String {
    tag_prefixes::kept(text)
        .into_iter()
        .map(|range| &text[range])
        .collect()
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
