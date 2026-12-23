//! Preserve every historical validation diagnostic when Changes is unavailable.

use mokly_catalogue::diagnostic::Warning;
use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_git::error;
use mokly_graph::error::GraphError;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_model::runtime_diagnostic::BUILD_CANCELLED;

use crate::build::BuildChanges;
use crate::changes_output::ChangeDiagnostic;
use crate::changes_policy;
use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::render_errors::{self, issue_text};

const SCRIPTS_HINT: Fixed = fixed!(
    "If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`."
);

pub(crate) fn details(error: &Error) -> Vec<ChangeDiagnostic> {
    let mut diagnostics = match error {
        Error::Base { source, .. } => details(source),
        Error::Catalogue {
            source: CatalogueError::Invalid { issues, .. },
        } => issues
            .iter()
            .map(|issue| ChangeDiagnostic {
                code: Code::BuildInvalid,
                message: issue_text(issue, Code::BuildInvalid),
            })
            .collect(),
        Error::Catalogue {
            source: CatalogueError::Config(issue),
        } => vec![ChangeDiagnostic {
            code: Code::ConfigInvalid,
            message: issue_text(issue, Code::ConfigInvalid),
        }],
        Error::Catalogue {
            source: CatalogueError::Runtime { source },
        } => {
            let diagnostic = render_errors::runtime(source);
            vec![ChangeDiagnostic {
                code: diagnostic.code,
                message: diagnostic.message,
            }]
        }
        Error::Graph { source } => render_errors::diagnostics(source)
            .into_iter()
            .map(|diagnostic| ChangeDiagnostic {
                code: diagnostic.code,
                message: diagnostic.message,
            })
            .collect(),
        _ => vec![ChangeDiagnostic {
            code: Code::BuildInvalid,
            message: Message::new().text(&error.text()),
        }],
    };
    append_scripts_hint(error, &mut diagnostics);
    diagnostics
}

pub(crate) fn warnings(error: &Error) -> Vec<Warning> {
    let records = match error {
        Error::Base { source, .. } => warnings(source),
        Error::Catalogue {
            source: CatalogueError::Invalid { warnings, .. },
        } => warnings.clone(),
        Error::Graph { source } => source.warnings(),
        _ => Vec::new(),
    };
    records
        .into_iter()
        .filter(|warning| matches!(warning.code, "base-dependencies" | "base-conversion"))
        .collect()
}

pub(crate) fn unavailable(error: &Error, base_ref: &str) -> Option<BuildChanges> {
    let Error::Base { commit, source, .. } = error else {
        return None;
    };
    if let Some(detail) = limit_detail(source) {
        let mut diagnostics = vec![ChangeDiagnostic {
            code: Code::BuildInvalid,
            message: detail,
        }];
        append_scripts_hint(error, &mut diagnostics);
        return Some(BuildChanges::Unavailable {
            base_ref: base_ref.into(),
            base_commit: commit.clone(),
            reason: fixed!("comparison limit reached"),
            diagnostics,
        });
    }
    let reason = changes_policy::unavailable(source)?;
    Some(BuildChanges::Unavailable {
        base_ref: base_ref.into(),
        base_commit: commit.clone(),
        reason,
        diagnostics: details(error),
    })
}

pub(crate) fn failure_code(error: &Error) -> Code {
    match error {
        Error::Git { .. } => Code::GitFailed,
        Error::Catalogue {
            source: CatalogueError::Runtime { source },
        } => render_errors::runtime(source).code,
        Error::Graph { source } => changes_policy::failure_code(source),
        Error::Cancelled => Code::BuildInvalid,
        Error::Base { source, .. } => failure_code(source),
        Error::SourceFailure { source } => failure_code(source),
        _ => Code::ReviewInvalid,
    }
}

fn limit_detail(error: &Error) -> Option<Message> {
    match error {
        Error::Limit { path, source } => Some(
            Message::new()
                .input(path)
                .fixed(fixed!(": "))
                .text(&plain(&source.to_string())),
        ),
        Error::Base { source, .. } => limit_detail(source),
        Error::SourceFailure { source } => limit_detail(source),
        _ => None,
    }
}

/// The text of a `mokly-git` error without its leading tag, such as
/// `[mokly-git/read] `, as input. The tag stays in place as input that does
/// not print, so the redactor still matches a secret that starts in it.
fn plain(message: &str) -> MessageText {
    let body = message
        .strip_prefix('[')
        .and_then(|message| message.split_once("] ").map(|(_, body)| body));
    match body {
        Some(body) => MessageText::new()
            .left_out(MessagePart::Input(
                message[..message.len() - body.len()].into(),
            ))
            .input(body),
        None => MessageText::new().input(message),
    }
}

/// Render a comparison failure with its recovery separate from rich detail.
pub(crate) fn failure(
    style: &Style,
    error: &Error,
    prefix: Message,
    redactor: &Redactor,
) -> SafeText {
    let code = failure_code(error);
    let message = prefix.append(failure_detail(error, style.mode));
    if style.mode == Mode::Rich
        && let Some(hint) = scripts_hint(error)
    {
        style.error_with_recovery(code, message, hint, redactor)
    } else {
        style.error(code, message, redactor)
    }
}

/// Keep the historical plain detail and omit recovery text from rich detail.
pub(crate) fn failure_detail(error: &Error, mode: Mode) -> Message {
    let detail = match error {
        Error::Git {
            source: error::Error::CommandFailed { status, stderr },
        } => {
            let status = status.map_or_else(
                || Message::from(fixed!("Git ended without an exit status")),
                |status| {
                    Message::new()
                        .fixed(fixed!("Git exited with status "))
                        .computed(status)
                },
            );
            if stderr.is_empty() {
                status
            } else {
                status
                    .fixed(fixed!(": "))
                    .input(String::from_utf8_lossy(stderr).trim())
            }
        }
        Error::Git { source } => Message::new().text(&plain(&source.to_string())),
        Error::Base { commit, source, .. } => Message::new()
            .fixed(fixed!("base "))
            .input(commit)
            .fixed(fixed!(": "))
            .append(failure_detail(source, mode)),
        Error::SourceFailure { source } => failure_detail(source, mode),
        Error::Catalogue {
            source: CatalogueError::Runtime { source },
        } => Message::new().text(&source.message),
        Error::Graph { source } => graph_detail(source),
        Error::Cancelled => Message::from(BUILD_CANCELLED),
        _ => Message::new().text(&error.text()),
    };
    if mode == Mode::Plain {
        with_scripts_hint(error, detail)
    } else {
        detail
    }
}

/// The render diagnostics of a graph failure on one line. The line feed
/// between them prints escaped, as on `origin/main`, where the redactor
/// escaped the joined text.
fn graph_detail(source: &GraphError) -> Message {
    render_errors::diagnostics(source)
        .into_iter()
        .enumerate()
        .fold(Message::new(), |detail, (index, diagnostic)| {
            let detail = if index == 0 {
                detail
            } else {
                detail.line_feed(LineFeeds::Escape)
            };
            detail.append(diagnostic.message)
        })
}

fn append_scripts_hint(error: &Error, diagnostics: &mut Vec<ChangeDiagnostic>) {
    if scripts_hint(error).is_some() {
        diagnostics.push(ChangeDiagnostic {
            code: Code::BuildInvalid,
            message: Message::from(SCRIPTS_HINT),
        });
    }
}

fn scripts_hint(error: &Error) -> Option<Fixed> {
    match error {
        Error::Base {
            scripts_off: true, ..
        } => Some(SCRIPTS_HINT),
        Error::Base { source, .. } => scripts_hint(source),
        Error::SourceFailure { source } => scripts_hint(source),
        _ => None,
    }
}

fn with_scripts_hint(error: &Error, detail: Message) -> Message {
    let Some(hint) = scripts_hint(error) else {
        return detail;
    };
    let separator = match detail.last_char() {
        Some('.' | '!' | '?') => fixed!(" "),
        _ => fixed!(". "),
    };
    detail.fixed(separator).fixed(hint)
}

#[cfg(test)]
#[path = "_tests_/scripts_hint_tests.rs"]
mod scripts_hint_tests;

#[cfg(test)]
#[path = "_tests_/comparison_text_tests.rs"]
mod comparison_text_tests;
