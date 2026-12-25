//! Render and catalogue diagnostics preserve normative user text without
//! internal crate prefixes.
//!
//! Each diagnostic is a [`Message`]: Mokly's own words and the diagnostic
//! codes that other Mokly crates give as `Fixed` are fixed, line and column
//! numbers are computed, the message of a catalogue issue, a runtime
//! diagnostic, a schema or props diagnostic, a stylesheet error, an HTML
//! authoring failure, a graph policy failure, or an unavailable resource, and
//! the text of an internal failure keep their fixed and input parts, and the
//! other text of other crates is input. An import, route, or PostCSS failure
//! of a stylesheet and an unavailable JavaScript render print the producer's
//! text without its crate tag.

use std::collections::BTreeSet;
use std::mem;

use mokly_catalogue::diagnostic::{self, Issue};
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::codes;
use crate::html_errors::html;
use crate::redaction::{LineFeeds, Message, PrintedKey};
use crate::tag_prefixes::without_leading_tag;
use crate::unprinted::{Unprinted, leading_tag};

/// One render diagnostic: its terminal category and its message.
pub(crate) struct Diagnostic {
    pub(crate) code: codes::Code,
    pub(crate) message: Message,
}

pub(crate) fn runtime(source: &RuntimeDiagnostic) -> Diagnostic {
    Diagnostic {
        code: runtime_code(source),
        message: Message::new().text(&source.message),
    }
}

fn runtime_code(source: &RuntimeDiagnostic) -> codes::Code {
    if source.code == RuntimeCode::Configuration {
        codes::Code::ConfigInvalid
    } else {
        codes::Code::BuildInvalid
    }
}

/// A source coordinate: the path as input, then the export name or the line
/// and column that Mokly formats. `feeds` gives the layout of the input.
pub(crate) fn location(source: &SourceLocation, feeds: LineFeeds) -> Message {
    let path = Message::new().input_with(&source.path, feeds);
    if let Some(export) = &source.export {
        path.fixed(fixed!(" export ")).input_with(export, feeds)
    } else if source.line == 0 || source.column == 0 {
        path
    } else {
        path.fixed(fixed!(":"))
            .computed(source.line)
            .fixed(fixed!(":"))
            .computed(source.column)
    }
}

/// Catalogue codes whose exact messages contain structural location lines.
pub(crate) fn has_location_lines(code: diagnostic::Code) -> bool {
    matches!(
        code,
        diagnostic::Code::DuplicateExport
            | diagnostic::Code::DuplicatePath
            | diagnostic::Code::CaseCollision
            | diagnostic::Code::DuplicateFolder
            | diagnostic::Code::DuplicateMovedFrom
    )
}

/// The text of a catalogue issue: its location, entry path, and inner code
/// tag around its message. The fixed words of the message stay fixed, and
/// its values are input. An issue with location lines is a block that keeps
/// the line feeds of its message. Another issue stays on one line.
pub(crate) fn issue_text(issue: &Issue, outer: codes::Code) -> Message {
    let feeds = if has_location_lines(issue.code) {
        LineFeeds::Keep
    } else {
        LineFeeds::Escape
    };
    let message = Message::new().text_with(&issue.message, feeds);
    let tag = Message::new()
        .fixed(fixed!("[mokly/"))
        .fixed(issue.code.as_fixed())
        .fixed(fixed!("] "));
    if issue.message_has_location {
        return tag.append(message);
    }
    let mut prefix = issue
        .location
        .as_ref()
        .map_or_else(Message::new, |source| location(source, feeds));
    if let Some(path) = &issue.entry_path {
        prefix = prefix
            .fixed(fixed!(" ("))
            .input_with(path, feeds)
            .fixed(fixed!(")"));
    }
    if !prefix.is_empty() {
        prefix = prefix.fixed(fixed!(": "));
    }
    if issue.code.as_str() == outer.presentation().0.as_str() {
        prefix.append(message)
    } else {
        prefix.append(tag).append(message)
    }
}

pub(crate) fn diagnostics(error: &GraphError) -> Vec<Diagnostic> {
    let mut output = Vec::new();
    let mut before = MessageText::new();
    collect(error, "", &mut before, &mut BTreeSet::new(), &mut output);
    if let Some(last) = output.last_mut() {
        let rest = MessageText::from(fixed!("\n")).append(before);
        last.message = mem::take(&mut last.message).left_out_text(&rest);
    }
    output
}

/// Add the diagnostic of each failure once for each subject, category, and
/// printed text. The key of a policy failure is its joined text without its
/// leading route. No line prints the key. `before` is the text since the last
/// diagnostic, which does not print: the tags of the failures around it, and a
/// repeated failure, as its raw parts and as its joined text.
fn collect(
    error: &GraphError,
    entry: &str,
    before: &mut MessageText,
    seen: &mut BTreeSet<(String, Fixed, PrintedKey)>,
    output: &mut Vec<Diagnostic>,
) {
    match error {
        GraphError::Attempt { failures, .. } => {
            *before = mem::take(before).append(leading_tag(&error.text()));
            for failure in failures {
                collect(failure, entry, before, seen, output);
            }
        }
        GraphError::Document { entry, source } => {
            *before = mem::take(before).append(leading_tag(&error.text()));
            collect(source, entry, before, seen, output);
        }
        _ => {
            let (subject, detail) = match error {
                GraphError::Invalid { route, message, .. } => {
                    let message = message.joined();
                    (
                        route
                            .rsplit_once("/index.")
                            .map_or(route.as_str(), |(entry, _)| entry),
                        Message::new().input(message.strip_prefix(route).unwrap_or(&message)),
                    )
                }
                _ => (entry, presentation(error, Unprinted::Drop)),
            };
            let source = match error {
                GraphError::Runtime { source }
                | GraphError::Css {
                    source: CssError::Runtime { source },
                } => Some(source),
                GraphError::Html { source } => source.runtime_diagnostic(),
                _ => None,
            };
            let code = source.map_or(codes::Code::BuildInvalid, runtime_code);
            let (category, ..) = code.presentation();
            if seen.insert((subject.into(), category, detail.printed_key())) {
                output.push(Diagnostic {
                    code,
                    message: Message::new()
                        .left_out_text(&mem::take(before))
                        .append(presentation(error, Unprinted::Keep)),
                });
            } else {
                *before = mem::take(before)
                    .append(error.text())
                    .input(error)
                    .fixed(fixed!("\n"));
            }
        }
    }
}

fn presentation(error: &GraphError, unprinted: Unprinted) -> Message {
    let text = error.text();
    let before = |end: &MessageText| unprinted.before(&text, end);
    match error {
        GraphError::Attempt { .. } | GraphError::Document { .. } => Message::new(),
        GraphError::Invalid { message, .. } | GraphError::ResourceUnavailable { message, .. } => {
            before(message).text(message)
        }
        GraphError::Runtime { source } => before(&source.message).text(&source.message),
        GraphError::Html { source } => before(&source.text()).append(html(source, unprinted)),
        GraphError::Css { source } => before(&source.text()).append(css(source, unprinted)),
        GraphError::InputsChanged { path } => {
            let path = MessageText::new().input(path.display());
            let words = fixed!("Source changed during delivery: ").into();
            unprinted
                .in_place_of(before(&path), &MessageText::new(), words)
                .text(&path)
        }
        GraphError::Internal(source) => before(&source.text()).text(&source.text()),
    }
}

fn css(error: &CssError, unprinted: Unprinted) -> Message {
    let text = error.text();
    let before = |end: &MessageText| unprinted.before(&text, end);
    match error {
        CssError::Internal(source) => before(&source.text()).text(&source.text()),
        CssError::Runtime { source } => before(&source.message).text(&source.message),
        CssError::Asset { message, .. } | CssError::Transform { message, .. } => {
            before(message).text(message)
        }
        CssError::Import { .. }
        | CssError::WorkspaceImport { .. }
        | CssError::RootRoute { .. }
        | CssError::PostcssUnavailable { .. } => Message::new().text(&without_leading_tag(&text)),
    }
}
