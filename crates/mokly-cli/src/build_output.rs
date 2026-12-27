//! Build warning, diagnostic, and catalogue-summary presentation.

use std::path::Path;

use mokly_catalogue::diagnostic::Warning;
use mokly_catalogue::error::CatalogueError;
use mokly_graph::error::GraphError;
use mokly_model::axes::EntryKind;
use mokly_model::fixed;
use mokly_model::runtime_diagnostic::BUILD_CANCELLED;

use crate::build::{BuildError, BuildSummary, strict_count};
use crate::changes_diagnostics;
use crate::codes::Code;
use crate::error_blocks::{self, ErrorBlock};
use crate::output::{Mode, Style};
use crate::pre_installation;
use crate::publication::failure::{BuildFailure, Category};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::tag_prefixes::without_leading_tag;
use crate::{base_failures, recovery_output, render_errors, static_errors};

/// Format a warning with one exact subject and no change to its diagnostic payload.
pub fn warnings(style: &Style, warnings: &[Warning], redactor: &Redactor) -> SafeText {
    warnings
        .iter()
        .map(|warning| {
            let line = Message::new()
                .fixed(style.mode.warning_prefix())
                .text(&warning.subject.text())
                .fixed(fixed!(": "))
                .text(&warning.message);
            if style.mode == Mode::Plain {
                return redactor.redact(&line.fixed(fixed!("\n")));
            }
            redactor.redact(&line).bounded(style.columns) + &SafeText::from(fixed!("\n"))
        })
        .collect()
}

/// Catalogue counts shared by build and Serve without comparison status. The
/// line holds Mokly's words and counts only.
pub fn catalogue_summary(style: &Style, summary: &BuildSummary) -> SafeText {
    if style.mode == Mode::Plain {
        return SafeText::default();
    }
    let mut text = SafeText::from(fixed!("  "));
    text.push_fixed(if style.ascii {
        fixed!("+")
    } else {
        fixed!("✔")
    });
    text.push_fixed(fixed!(" Catalogue ready"));
    for (kind, noun) in [
        (EntryKind::Screen, fixed!("screen")),
        (EntryKind::Page, fixed!("page")),
        (EntryKind::Document, fixed!("document")),
        (EntryKind::UseCase, fixed!("use case")),
        (EntryKind::Component, fixed!("component")),
    ] {
        if let Some(count) = summary.counts.get(&kind).filter(|count| **count > 0) {
            text.push_fixed(fixed!(" · "));
            text.push_computed(*count);
            text.push_fixed(fixed!(" "));
            text.push_fixed(noun);
            if *count != 1 {
                text.push_fixed(fixed!("s"));
            }
        }
    }
    text.bounded(style.columns) + &SafeText::from(fixed!("\n"))
}

/// Report retained warnings first, then the command's typed failure.
pub fn failure(style: &Style, failure: &BuildError, redactor: &Redactor, cwd: &Path) -> SafeText {
    failure_detail(style, failure, redactor) + &recovery_output::build(failure, cwd, redactor)
}

fn failure_detail(style: &Style, failure: &BuildError, redactor: &Redactor) -> SafeText {
    if pre_installation::cancelled(failure) && !matches!(failure, BuildError::Shutdown { .. }) {
        return style.error(Code::BuildInvalid, BUILD_CANCELLED, redactor);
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
    error_blocks::text(failure_blocks(style, failure, redactor))
}

/// The typed failure details, one block for each printed error.
pub fn failure_blocks(style: &Style, failure: &BuildError, redactor: &Redactor) -> Vec<ErrorBlock> {
    let block = match failure {
        BuildError::Comparison {
            base_ref, source, ..
        } => {
            if matches!(source.as_ref(), mokly_compare::error::Error::Git { .. }) {
                let message = base_failures::comparison_git(base_ref, source);
                return vec![style.block(Code::GitFailed, message, redactor)];
            }
            let prefix = base_failures::comparison(base_ref);
            ErrorBlock {
                code: changes_diagnostics::failure_code(source),
                text: changes_diagnostics::failure(style, source, prefix, redactor),
            }
        }
        BuildError::RestartRequired { setting } => {
            let message = Message::new()
                .fixed(*setting)
                .fixed(fixed!(" changed. Restart Serve to apply this setting."));
            style.block(Code::BuildInvalid, message, redactor)
        }
        BuildError::Interrupted { .. }
        | BuildError::Cancelled
        | BuildError::Static {
            source: mokly_static::error::Error::Cancelled,
        } => style.block(Code::BuildInvalid, BUILD_CANCELLED, redactor),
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
                recovery_output::cancelled(primary)
            } else {
                recovery_output::cause(primary)
            };
            let message = recovery_output::shutdown_failed(primary, shutdown);
            style.block(code, message, redactor)
        }
        BuildError::Cleanup { .. } => style.block(
            Code::ExportInvalid,
            recovery_output::cause(failure),
            redactor,
        ),
        BuildError::Viewer => style.block(
            Code::ViewerUnavailable,
            fixed!("Build or reinstall the matching @mokly/viewer package and retry."),
            redactor,
        ),
        BuildError::Static {
            source: mokly_static::error::Error::UploadField { source },
        } => {
            let problem = Message::new().text(&source.problem());
            let recovery = source.recovery();
            ErrorBlock {
                code: Code::ExportInvalid,
                text: style.error_with_recovery(Code::ExportInvalid, problem, recovery, redactor),
            }
        }
        BuildError::Static { source } => style.block(
            static_errors::code(source),
            static_errors::detail(source, LineFeeds::Keep),
            redactor,
        ),
        BuildError::Git { base, source } => {
            style.block(Code::GitFailed, base_failures::git(base, source), redactor)
        }
        BuildError::Rendering { source, .. } => return render_blocks(style, source, redactor),
        BuildError::Strict { warnings: records } => {
            let count = strict_count(records);
            let message = Message::new().computed(count).fixed(if count == 1 {
                fixed!(" build warning with --strict")
            } else {
                fixed!(" build warnings with --strict")
            });
            style.block(Code::BuildInvalid, message, redactor)
        }
        BuildError::Catalogue {
            source: CatalogueError::Invalid { issues, .. },
        } => {
            return issues
                .iter()
                .map(|issue| {
                    style.block(
                        Code::BuildInvalid,
                        render_errors::issue_text(issue, Code::BuildInvalid),
                        redactor,
                    )
                })
                .collect();
        }
        BuildError::Catalogue {
            source: CatalogueError::Runtime { source, .. },
        } => {
            let diagnostic = render_errors::runtime(source);
            style.block(diagnostic.code, diagnostic.message, redactor)
        }
        BuildError::Catalogue {
            source: CatalogueError::Config(issue),
        } => style.block(
            Code::ConfigInvalid,
            render_errors::issue_text(issue, Code::ConfigInvalid),
            redactor,
        ),
        BuildError::Catalogue {
            source: source @ CatalogueError::ConfigMissing { .. },
        } => style.block(
            Code::ConfigMissing,
            Message::new().text(&without_leading_tag(&source.text())),
            redactor,
        ),
        BuildError::Catalogue { source } => style.block(
            Code::BuildInvalid,
            Message::new().text(&source.text()),
            redactor,
        ),
    };
    vec![block]
}

/// Report borrowed graph failures without repeating per-request build warnings.
pub fn render_diagnostics(style: &Style, error: &GraphError, redactor: &Redactor) -> SafeText {
    error_blocks::text(render_blocks(style, error, redactor))
}

/// The graph failure details, one block for each printed error.
pub fn render_blocks(style: &Style, error: &GraphError, redactor: &Redactor) -> Vec<ErrorBlock> {
    render_errors::diagnostics(error)
        .into_iter()
        .map(|diagnostic| style.block(diagnostic.code, diagnostic.message, redactor))
        .collect()
}

#[cfg(test)]
#[path = "_tests_/build_output_tests.rs"]
mod build_output_tests;

#[cfg(test)]
#[path = "_tests_/static_failure_tests.rs"]
mod static_failure_tests;

#[cfg(test)]
#[path = "_tests_/static_secret_tests.rs"]
mod static_secret_tests;

#[cfg(test)]
#[path = "_tests_/catalogue_failure_tests.rs"]
mod catalogue_failure_tests;

#[cfg(test)]
#[path = "_tests_/render_failure_tests.rs"]
mod render_failure_tests;

#[cfg(test)]
#[path = "_tests_/combined_block_tests.rs"]
mod combined_block_tests;

#[cfg(test)]
#[path = "_tests_/comparison_secret_tests.rs"]
mod comparison_secret_tests;

#[cfg(test)]
#[path = "_tests_/comparison_words_tests.rs"]
mod comparison_words_tests;
