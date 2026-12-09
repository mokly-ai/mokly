//! Render and catalogue diagnostics preserve normative user text without
//! internal crate prefixes.
//!
//! Each diagnostic is a [`Message`]: Mokly's own words are fixed, line and
//! column numbers and the diagnostic codes of other Mokly crates are
//! computed, the message of a catalogue issue, a runtime diagnostic, or a
//! schema or props diagnostic keeps its fixed and input parts, and the other
//! text of other crates is input.

use std::collections::BTreeSet;

use mokly_catalogue::diagnostic::{self, Issue};
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::error::ModelError;
use mokly_model::fixed;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::codes;
use crate::computed_labels::{CatalogueCode, HtmlCode, ModelCode};
use crate::redaction::{LineFeeds, Message};

/// One render diagnostic: its terminal category and its message.
pub(crate) struct Diagnostic {
    pub(crate) code: codes::Code,
    pub(crate) message: Message,
}

pub(crate) fn runtime(source: &RuntimeDiagnostic) -> Diagnostic {
    Diagnostic {
        code: if source.code == RuntimeCode::Configuration {
            codes::Code::ConfigInvalid
        } else {
            codes::Code::BuildInvalid
        },
        message: Message::new().text(&source.message),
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
        .computed(CatalogueCode(issue.code))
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
    collect(error, "", &mut BTreeSet::new(), &mut output);
    output
}

fn collect(
    error: &GraphError,
    entry: &str,
    seen: &mut BTreeSet<(String, Message)>,
    output: &mut Vec<Diagnostic>,
) {
    match error {
        GraphError::Attempt { failures, .. } => {
            for failure in failures {
                collect(failure, entry, seen, output);
            }
        }
        GraphError::Document { entry, source } => collect(source, entry, seen, output),
        _ => {
            let (subject, detail) = match error {
                GraphError::Invalid { route, message, .. } => (
                    route
                        .rsplit_once("/index.")
                        .map_or(route.as_str(), |(entry, _)| entry),
                    Message::new().input(message.strip_prefix(route).unwrap_or(message)),
                ),
                _ => (entry, presentation(error)),
            };
            if seen.insert((subject.into(), detail)) {
                let source = match error {
                    GraphError::Runtime { source }
                    | GraphError::Css {
                        source: CssError::Runtime { source },
                    } => Some(source),
                    GraphError::Html { source } => source.runtime_diagnostic(),
                    _ => None,
                };
                output.push(source.map_or_else(
                    || Diagnostic {
                        code: codes::Code::BuildInvalid,
                        message: presentation(error),
                    },
                    runtime,
                ));
            }
        }
    }
}

fn presentation(error: &GraphError) -> Message {
    match error {
        GraphError::Attempt { .. } | GraphError::Document { .. } => Message::new(),
        GraphError::Invalid { message, .. } | GraphError::ResourceUnavailable { message, .. } => {
            Message::new().input(message)
        }
        GraphError::Runtime { source } => Message::new().text(&source.message),
        GraphError::Html { source } => html(source),
        GraphError::Css { source } => css(source),
        GraphError::InputsChanged { path } => Message::new()
            .fixed(fixed!("Source changed during delivery: "))
            .input(path.display()),
        GraphError::Internal(source) => Message::new().input(source),
    }
}

fn html(error: &HtmlError) -> Message {
    match error {
        HtmlError::Attempt { source, .. } => html(source),
        HtmlError::Runtime { source } => Message::new().text(&source.message),
        HtmlError::Route { source, .. } | HtmlError::Located { source, .. }
            if source.runtime_diagnostic().is_some() =>
        {
            html(source)
        }
        HtmlError::Located { source, .. } if source.location().is_some() => html(source),
        HtmlError::Route { source, .. } if source.location().is_some() => html(source),
        HtmlError::Route { route, source } => Message::new()
            .input(route)
            .fixed(fixed!(": "))
            .append(html(source)),
        HtmlError::Located {
            location: source_location,
            source,
        } => location(source_location, LineFeeds::Escape)
            .fixed(fixed!(": "))
            .append(html(source)),
        HtmlError::Invalid {
            code,
            message,
            location,
        } => {
            let location = location.as_ref().map_or_else(Message::new, |source| {
                self::location(source, LineFeeds::Escape).fixed(fixed!(": "))
            });
            if *code == Code::BuildInvalid {
                location.input(message)
            } else {
                location
                    .fixed(fixed!("[mokly/"))
                    .computed(HtmlCode(*code))
                    .fixed(fixed!("] "))
                    .input(message)
            }
        }
        HtmlError::Props { source } => match source {
            ModelError::Props(diagnostic) | ModelError::Schema(diagnostic) => {
                let variant = diagnostic
                    .variant
                    .as_ref()
                    .map_or_else(Message::new, |variant| {
                        Message::new().fixed(fixed!(" variant ")).input(variant)
                    });
                Message::new()
                    .fixed(fixed!("[mokly/"))
                    .computed(ModelCode(diagnostic.code))
                    .fixed(fixed!("] "))
                    .input(&diagnostic.entry)
                    .append(variant)
                    .fixed(fixed!(" at "))
                    .input(format!("{:?}", diagnostic.path))
                    .fixed(fixed!(": "))
                    .text(&diagnostic.message)
            }
            ModelError::Internal(source) => Message::new().text(&source.text()),
        },
        HtmlError::FragmentUnavailable { handle } => Message::new()
            .fixed(fixed!("JavaScript rendering is unavailable for "))
            .input(handle),
        HtmlError::Internal(source) => Message::new().input(source),
    }
}

fn css(error: &CssError) -> Message {
    match error {
        CssError::Internal(source) => Message::new().input(source),
        CssError::Runtime { source } => Message::new().text(&source.message),
        CssError::Asset { message, .. } | CssError::Transform { message, .. } => {
            Message::new().input(message)
        }
        CssError::Import {
            stylesheet,
            specifier,
        } => Message::new()
            .fixed(fixed!("could not resolve CSS @import in "))
            .input(stylesheet)
            .fixed(fixed!(": "))
            .input(specifier)
            .fixed(fixed!("; use an existing stylesheet inside repoRoot")),
        CssError::WorkspaceImport {
            stylesheet,
            specifier,
            package,
        } => Message::new()
            .fixed(fixed!("could not resolve CSS @import in "))
            .input(stylesheet)
            .fixed(fixed!(": "))
            .input(specifier)
            .fixed(fixed!("; set moduleResolution.sourcePackages for "))
            .input(package),
        CssError::RootRoute { path } => Message::new()
            .fixed(fixed!("cannot deliver imported CSS for "))
            .input(path)
            .fixed(fixed!(": the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)")),
        CssError::PostcssUnavailable { module } => Message::new()
            .fixed(fixed!("consumer PostCSS requires a sidecar: "))
            .input(module),
    }
}
