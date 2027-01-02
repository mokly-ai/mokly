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
use std::path::Path;

use mokly_catalogue::diagnostic::{self, Issue};
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::html_errors::html;
use crate::redaction::{LineFeeds, Message, PrintedKey};
use crate::tag_prefixes::without_leading_tag;
use crate::unprinted::{before, leading_tag};
use crate::{changes_policy, codes};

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
fn has_location_lines(code: diagnostic::Code) -> bool {
    matches!(
        code,
        diagnostic::Code::DuplicateExport
            | diagnostic::Code::DuplicatePath
            | diagnostic::Code::CaseCollision
            | diagnostic::Code::DuplicateFolder
            | diagnostic::Code::DuplicateMovedFrom
    )
}

/// The parts of a catalogue issue that the build, the base, and watched Serve
/// print alike. Each printer adds its own prefix and width around them.
pub(crate) struct IssueParts {
    /// The layout of the line feeds of the message: an issue with location
    /// lines is a block that keeps them, and another issue stays on one line.
    pub(crate) feeds: LineFeeds,
    /// The inner code tag and the space after it.
    pub(crate) tag: Message,
    /// The message in that layout. Its fixed words stay fixed, and its values
    /// are input.
    pub(crate) message: Message,
}

pub(crate) fn issue_parts(issue: &Issue) -> IssueParts {
    let feeds = if has_location_lines(issue.code) {
        LineFeeds::Keep
    } else {
        LineFeeds::Escape
    };
    IssueParts {
        feeds,
        tag: Message::new()
            .fixed(fixed!("[mokly/"))
            .fixed(issue.code.as_fixed())
            .fixed(fixed!("] ")),
        message: Message::new().text_with(&issue.message, feeds),
    }
}

/// The text of a catalogue issue: its location, entry path, and inner code
/// tag around its message.
pub(crate) fn issue_text(issue: &Issue, outer: codes::Code) -> Message {
    let IssueParts {
        feeds,
        tag,
        message,
    } = issue_parts(issue);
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
    let mut before = Message::new();
    collect(error, "", &mut before, &mut BTreeSet::new(), &mut output);
    if let Some(last) = output.last_mut() {
        last.message = mem::take(&mut last.message)
            .left_out_message(fixed!("\n").into())
            .append(before);
    }
    output
}

/// Add the diagnostic of each failure once for each subject, category, and
/// printed text. The key of a policy failure is its joined text without its
/// leading route. No line prints the key. `before` is the text since the last
/// diagnostic, which does not print: the tags of the failures around it, and
/// the diagnostic of a repeated failure.
fn collect(
    error: &GraphError,
    entry: &str,
    before: &mut Message,
    seen: &mut BTreeSet<(String, Fixed, PrintedKey)>,
    output: &mut Vec<Diagnostic>,
) {
    match error {
        GraphError::Attempt { failures, .. } => {
            *before = mem::take(before).left_out_text(&leading_tag(&error.text()));
            for failure in failures {
                collect(failure, entry, before, seen, output);
            }
        }
        GraphError::Document { entry, source } => {
            *before = mem::take(before).left_out_text(&leading_tag(&error.text()));
            collect(source, entry, before, seen, output);
        }
        _ => {
            let message = presentation(error);
            let (subject, key) = match error {
                GraphError::Invalid { route, message, .. } => {
                    let message = message.joined();
                    let detail = message.strip_prefix(route).unwrap_or(&message);
                    (
                        route
                            .rsplit_once("/index.")
                            .map_or(route.as_str(), |(entry, _)| entry),
                        Message::new().input(detail).printed_key(),
                    )
                }
                _ => (entry, message.printed_key()),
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
            if seen.insert((subject.into(), category, key)) {
                output.push(Diagnostic {
                    code,
                    message: mem::take(before).append(message),
                });
            } else {
                *before = mem::take(before)
                    .left_out_message(message)
                    .left_out_message(fixed!("\n").into());
            }
        }
    }
}

fn presentation(error: &GraphError) -> Message {
    let text = error.text();
    let before = |end: &MessageText| Message::new().left_out_text(&before(&text, end));
    match error {
        GraphError::Attempt { .. } | GraphError::Document { .. } => Message::new(),
        GraphError::Invalid { message, .. } | GraphError::ResourceUnavailable { message, .. } => {
            before(message).text(message)
        }
        GraphError::Runtime { source } => before(&source.message).text(&source.message),
        GraphError::Html { source } => before(&source.text()).append(html(source)),
        GraphError::Css { source } => before(&source.text()).append(css(source)),
        GraphError::InputsChanged { path } => {
            let path = MessageText::new().input(path.display());
            let words = Message::from(fixed!("Source changed during delivery: "));
            before(&path)
                .in_place_of(&MessageText::new(), words)
                .text(&path)
        }
        GraphError::Internal(source) => match changes_policy::base_changed(source) {
            Some(path) => base_changed(&text, path),
            None => before(&source.text()).text(&source.text()),
        },
    }
}

/// A changed file of the base copy. A later build trusts the copy, so only a new copy repairs damage.
pub(crate) fn base_changed(text: &MessageText, path: &Path) -> Message {
    let words = Message::from(fixed!("Base file changed during the build: "));
    Message::new()
        .in_place_of(text, words)
        .input(path.display())
        .fixed(fixed!(
            ". If the setup of the base does not write this file, delete the Mokly cache folder and build again."
        ))
}

fn css(error: &CssError) -> Message {
    let text = error.text();
    let before = |end: &MessageText| Message::new().left_out_text(&before(&text, end));
    match error {
        CssError::Repairable { source, .. } => css(source),
        CssError::Internal(source) => match changes_policy::base_changed(source) {
            Some(path) => base_changed(&text, path),
            None => before(&source.text()).text(&source.text()),
        },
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
