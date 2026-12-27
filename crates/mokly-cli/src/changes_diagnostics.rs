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
use crate::codes::Code;
use crate::output::{Mode, Style};
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::render_errors;
use crate::tag_prefixes::without_leading_tag;
use crate::unprinted::{before, leading_tag};
use crate::{base_diagnostics, changes_policy};

const SCRIPTS_HINT: Fixed = fixed!(
    "If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`."
);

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

/// The unavailable Changes of `build` and `publish`. The scripts hint is the last
/// diagnostic.
pub(crate) fn unavailable(error: &Error, base_ref: &str) -> Option<BuildChanges> {
    let base = base_diagnostics::failure_of(error)?;
    let mut diagnostics = base.diagnostics;
    diagnostics.extend(base.hint.map(|hint| ChangeDiagnostic {
        code: Code::BuildInvalid,
        message: hint.into(),
    }));
    Some(BuildChanges::Unavailable {
        base_ref: base_ref.into(),
        base_commit: base.commit.into(),
        reason: base.reason,
        diagnostics,
    })
}

pub(crate) fn failure_code(error: &Error) -> Code {
    match error {
        Error::Git { .. } => Code::GitFailed,
        Error::Catalogue {
            source: CatalogueError::Runtime { source, .. },
        } => render_errors::runtime(source).code,
        Error::Graph { source } => changes_policy::failure_code(source),
        Error::Cancelled => Code::BuildInvalid,
        Error::Base { source, .. } => failure_code(source),
        Error::SourceFailure { source } => failure_code(source),
        _ => Code::ReviewInvalid,
    }
}

/// The text of a `mokly-git` error without its leading tag, such as
/// `[mokly-git/read] `, as input. The tag stays in place as input that does
/// not print, so the redactor still matches a secret that starts in it.
pub(crate) fn plain(message: &str) -> MessageText {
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
/// The text of the error that the detail leaves out or prints in other words
/// stays in place as text that does not print.
pub(crate) fn failure_detail(error: &Error, mode: Mode) -> Message {
    let text = error.text();
    let tag = || Message::new().left_out_text(&leading_tag(&text));
    let detail = match error {
        Error::Git {
            source: source @ error::Error::CommandFailed { status, stderr },
        } => {
            let message = command_failed(tag(), source, *status);
            if stderr.is_empty() {
                message
            } else {
                message
                    .fixed(fixed!(": "))
                    .input(String::from_utf8_lossy(stderr).trim())
            }
        }
        Error::Git { source } => tag().text(&plain(&source.to_string())),
        Error::Base { commit, source, .. } => tag()
            .fixed(fixed!("base "))
            .input(commit)
            .fixed(fixed!(": "))
            .append(failure_detail(source, mode)),
        Error::SourceFailure { source } => tag().append(failure_detail(source, mode)),
        Error::Catalogue {
            source: CatalogueError::Runtime { source, .. },
        } => Message::new()
            .left_out_text(&before(&text, &source.message))
            .text(&source.message),
        Error::Graph { source } => tag().append(graph_detail(source)),
        Error::Cancelled => {
            Message::new().in_place_of(&without_leading_tag(&text), BUILD_CANCELLED)
        }
        _ => Message::new().text(&text),
    };
    if mode == Mode::Plain {
        with_hint(scripts_hint(error), detail)
    } else {
        detail
    }
}

/// Add the failure of a Git command without what it wrote to stderr.
pub(crate) fn command_failed(
    message: Message,
    source: &error::Error,
    status: Option<i32>,
) -> Message {
    let git = plain(&source.to_string());
    match status {
        Some(status) => message
            .left_out_text(&leading_tag(&git))
            .fixed(fixed!("Git exited with status "))
            .left_out_text(&fixed!("Some(").into())
            .computed(status)
            .left_out_text(&fixed!(")").into()),
        None => message.in_place_of(&git, fixed!("Git ended without an exit status")),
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

pub(crate) fn scripts_hint(error: &Error) -> Option<Fixed> {
    match error {
        Error::Base {
            scripts_off: true, ..
        } => Some(SCRIPTS_HINT),
        Error::Base { source, .. } => scripts_hint(source),
        Error::SourceFailure { source } => scripts_hint(source),
        _ => None,
    }
}

/// Add the scripts hint as the last sentence of a plain detail. After a list of
/// locations it has its own line, so the last location keeps its text.
pub(crate) fn with_hint(hint: Option<Fixed>, detail: Message) -> Message {
    let Some(hint) = hint else {
        return detail;
    };
    let separator = match detail.last_char() {
        _ if detail.has_line_breaks() => fixed!("\n  "),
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
