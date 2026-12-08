//! Build warning, diagnostic, and discovery-summary presentation.

use std::path::Path;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::error::CatalogueError;
use mokly_graph::error::GraphError;
use mokly_model::axes::EntryKind;
use serde_json::Value;

use crate::build::{BuildError, BuildSummary, strict_count};
use crate::changes_diagnostics;
use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::pre_installation;
use crate::publication::failure::{BuildFailure, Category};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::{recovery_output, render_errors, static_errors};

/// The detail of a cancelled build.
const CANCELLED: &str = "build cancelled";

/// Format a warning with one exact subject and no change to its diagnostic payload.
pub fn warnings(style: &Style, warnings: &[Warning], redactor: &Redactor) -> SafeText {
    warnings
        .iter()
        .map(|warning| {
            let message = subject(&warning.subject)
                .fixed(": ")
                .input(&warning.message);
            if style.mode == Mode::Plain {
                let line = Message::new().fixed("[mokly/warning] ").append(message);
                return redactor.redact(&line.fixed("\n"));
            }
            let line = Message::new().fixed("  ! ").append(message);
            redactor.redact(&line).bounded(style.columns) + &SafeText::from("\n")
        })
        .collect()
}

/// The subject that `Warning::printed_subject` prints: the subject kind is
/// fixed, and the path, which that method quotes as a JSON string, is input.
fn subject(subject: &WarningSubject) -> Message {
    let (kind, path) = match subject {
        WarningSubject::Route(path) => return Message::new().input(path),
        WarningSubject::Entry(path) => ("entry ", path),
        WarningSubject::Component(path) => ("component ", path),
        WarningSubject::Folder(path) => ("folder ", path),
        WarningSubject::Configuration(path) => ("configuration ", path),
    };
    Message::new()
        .fixed(kind)
        .input(Value::String(path.clone()))
}

/// Discovery-only success. Plain mode adds no phase line and names no output.
pub fn summary(style: &Style, summary: &BuildSummary, redactor: &Redactor) -> SafeText {
    catalogue_summary(style, summary)
        + &crate::changes_output::summary(style, &summary.changes, redactor)
}

/// Catalogue counts shared by build and Serve without comparison status. The
/// line holds Mokly's words and counts only.
pub fn catalogue_summary(style: &Style, summary: &BuildSummary) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let mut text = SafeText::from("  ");
    text.push_fixed(if style.ascii { "+" } else { "✔" });
    text.push_fixed(" Catalogue ready");
    for (kind, noun) in [
        (EntryKind::Screen, "screen"),
        (EntryKind::Page, "page"),
        (EntryKind::Document, "document"),
        (EntryKind::UseCase, "use case"),
        (EntryKind::Component, "component"),
    ] {
        if let Some(count) = summary.counts.get(&kind).filter(|count| **count > 0) {
            text.push_fixed(" · ");
            text.push_computed(*count);
            text.push_fixed(" ");
            text.push_fixed(noun);
            if *count != 1 {
                text.push_fixed("s");
            }
        }
    }
    text.bounded(style.columns) + &SafeText::from("\n")
}

/// Report retained warnings first, then the command's typed failure.
pub fn failure(style: &Style, failure: &BuildError, redactor: &Redactor, cwd: &Path) -> SafeText {
    failure_detail(style, failure, redactor) + &recovery_output::build(failure, cwd, redactor)
}

fn failure_detail(style: &Style, failure: &BuildError, redactor: &Redactor) -> SafeText {
    if pre_installation::cancelled(failure) && !matches!(failure, BuildError::Shutdown { .. }) {
        return style.error(Code::BuildInvalid, CANCELLED, redactor);
    }
    warnings(style, &warning_records(failure), redactor)
        + &failure_diagnostics(style, failure, redactor)
}

/// Retained warnings from one failed preparation attempt.
pub fn warning_records(failure: &BuildError) -> Vec<Warning> {
    let mut records = match failure {
        BuildError::Strict { warnings } | BuildError::Comparison { warnings, .. } => {
            warnings.clone()
        }
        BuildError::Catalogue {
            source: CatalogueError::Invalid { warnings, .. },
        } => warnings.clone(),
        BuildError::Rendering { source, warnings } => {
            let mut records = warnings.clone();
            records.extend(source.warnings());
            records
        }
        _ => Vec::new(),
    };
    mokly_catalogue::diagnostic::normalize_warnings(&mut records);
    records
}

/// Format only typed failure details, so watched actions can own warning order.
pub fn failure_diagnostics(style: &Style, failure: &BuildError, redactor: &Redactor) -> SafeText {
    match failure {
        BuildError::Comparison {
            base_ref, source, ..
        } => {
            if matches!(source.as_ref(), mokly_compare::error::Error::Git { .. }) {
                return style.error(Code::GitFailed, git_failed(base_ref), redactor);
            }
            let prefix = Message::new()
                .fixed("comparison against base ref ")
                .input(format!("{base_ref:?}"))
                .fixed(" failed: ");
            changes_diagnostics::failure(style, source, prefix, redactor)
        }
        BuildError::RestartRequired { setting } => {
            let message = Message::new()
                .fixed(setting)
                .fixed(" changed. Restart Serve to apply this setting.");
            style.error(Code::BuildInvalid, message, redactor)
        }
        BuildError::Interrupted { .. }
        | BuildError::Cancelled
        | BuildError::Static {
            source: mokly_static::error::Error::Cancelled,
        } => style.error(Code::BuildInvalid, CANCELLED, redactor),
        BuildError::Shutdown { primary, shutdown } => {
            let cancelled = pre_installation::cancelled(primary);
            let code = if cancelled {
                Code::BuildInvalid
            } else {
                match primary.category() {
                    Category::BuildInvalid => Code::BuildInvalid,
                    Category::ConfigInvalid => Code::ConfigInvalid,
                    Category::ConfigMissing => Code::ConfigMissing,
                    Category::ExportInvalid => Code::ExportInvalid,
                    Category::GitFailed => Code::GitFailed,
                    Category::ReviewInvalid => Code::ReviewInvalid,
                    Category::ServerFailed => Code::ViewerUnavailable,
                }
            };
            let primary = if cancelled {
                Message::from(CANCELLED)
            } else {
                recovery_output::cause(primary)
            };
            let message = primary
                .fixed("\nRender shutdown failed: ")
                .append(recovery_output::cause(shutdown));
            style.error(code, message, redactor)
        }
        BuildError::Cleanup {
            primary, cleanup, ..
        } => {
            let message = recovery_output::cause(primary)
                .fixed("\nRecovery failed: ")
                .append(static_errors::detail(cleanup, LineFeeds::Keep));
            style.error(Code::ExportInvalid, message, redactor)
        }
        BuildError::Viewer => style.error(
            Code::ViewerUnavailable,
            "Build or reinstall the matching @mokly/viewer package and retry.",
            redactor,
        ),
        BuildError::Static { source } => style.error(
            static_errors::code(source),
            static_errors::detail(source, LineFeeds::Keep),
            redactor,
        ),
        BuildError::Git { base, .. } => style.error(Code::GitFailed, git_failed(base), redactor),
        BuildError::Rendering { source, .. } => render_diagnostics(style, source, redactor),
        BuildError::Strict { warnings: records } => {
            let count = strict_count(records);
            let message = Message::new().computed(count).fixed(if count == 1 {
                " build warning with --strict"
            } else {
                " build warnings with --strict"
            });
            style.error(Code::BuildInvalid, message, redactor)
        }
        BuildError::Catalogue {
            source: CatalogueError::Invalid { issues, .. },
        } => issues
            .iter()
            .map(|issue| {
                style.error(
                    Code::BuildInvalid,
                    render_errors::issue_text(issue, Code::BuildInvalid),
                    redactor,
                )
            })
            .collect(),
        BuildError::Catalogue {
            source: CatalogueError::Runtime { source },
        } => {
            let diagnostic = render_errors::runtime(source);
            style.error(diagnostic.code, diagnostic.message, redactor)
        }
        BuildError::Catalogue {
            source: CatalogueError::Config(issue),
        } => style.error(
            Code::ConfigInvalid,
            render_errors::issue_text(issue, Code::ConfigInvalid),
            redactor,
        ),
        BuildError::Catalogue {
            source: CatalogueError::ConfigMissing { searched },
        } => {
            let message = Message::new()
                .fixed("no mokly.config.json found; searched: ")
                .input(searched.join(", "));
            style.error(Code::ConfigMissing, message, redactor)
        }
        BuildError::Catalogue { source } => {
            style.error(Code::BuildInvalid, Message::new().input(source), redactor)
        }
    }
}

/// The Git failure of a base ref, with the ref as input.
fn git_failed(base: &str) -> Message {
    Message::new()
        .fixed("Git information could not be read for ")
        .input(base)
        .fixed(". Check the repository and configured base.")
}

/// Report borrowed graph failures without repeating per-request build warnings.
pub fn render_diagnostics(style: &Style, error: &GraphError, redactor: &Redactor) -> SafeText {
    render_errors::diagnostics(error)
        .into_iter()
        .map(|diagnostic| style.error(diagnostic.code, diagnostic.message, redactor))
        .collect()
}

#[cfg(test)]
#[path = "_tests_/build_output_tests.rs"]
mod build_output_tests;

#[cfg(test)]
#[path = "_tests_/static_failure_tests.rs"]
mod static_failure_tests;
