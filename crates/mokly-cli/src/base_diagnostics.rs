//! The diagnostics of a base commit that makes Changes unavailable. `build`, `publish`,
//! and Serve print the same list, one base line for each diagnostic.

use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_git::error::Error as GitError;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::MessageText;

use crate::changes_diagnostics::{command_failed, failure, failure_code, failure_detail};
use crate::changes_diagnostics::{plain, scripts_hint, with_hint};
use crate::changes_output::ChangeDiagnostic;
use crate::changes_policy;
use crate::codes::Code;
use crate::error_blocks::ErrorBlock;
use crate::output::{Mode, Style};
use crate::redaction::{LineFeeds, Message, Redactor};
use crate::render_errors::{self, issue_text};
use crate::tag_prefixes::without_prefixes;
use crate::unprinted::leading_tag;

/// A failure of the base commit that makes Changes unavailable.
pub(crate) struct BaseFailure<'a> {
    pub(crate) commit: &'a str,
    pub(crate) reason: Fixed,
    pub(crate) diagnostics: Vec<ChangeDiagnostic>,
    /// The scripts hint, the recovery action after a scripts-off install.
    pub(crate) hint: Option<Fixed>,
}

/// Return the failure and its diagnostics, or `None` for a failure that ends the
/// comparison with an error.
pub(crate) fn failure_of(error: &Error) -> Option<BaseFailure<'_>> {
    let Error::Base { commit, source, .. } = error else {
        return None;
    };
    let (reason, diagnostics) = match limit(source, Message::new()) {
        Some(message) => (
            fixed!("comparison limit reached"),
            vec![ChangeDiagnostic {
                code: Code::BuildInvalid,
                message,
            }],
        ),
        None => (
            changes_policy::unavailable(source)?,
            details(source, Message::new()),
        ),
    };
    Some(BaseFailure {
        commit,
        reason,
        diagnostics,
        hint: scripts_hint(error),
    })
}

/// The base line of one diagnostic: its full base commit, its code, and its text. The
/// code is no text of the failure, so a secret that it splits still matches.
pub(crate) fn line(commit: &str, diagnostic: &ChangeDiagnostic) -> Message {
    let code = Message::new()
        .fixed(fixed!("[mokly/"))
        .fixed(diagnostic.code.presentation().0)
        .fixed(fixed!("] "));
    commit_prefix(commit)
        .in_place_of(&MessageText::new(), code)
        .append(diagnostic.message.clone())
}

/// The error blocks of a failed comparison in Serve. Plain mode prints one error for
/// each base line. Rich mode prints one block with a detail line for each base line.
/// The scripts hint is the recovery action of the last or only block.
pub(crate) fn serve_blocks(style: &Style, error: &Error, redactor: &Redactor) -> Vec<ErrorBlock> {
    let Some(base) = failure_of(error) else {
        return vec![ErrorBlock {
            code: failure_code(error),
            text: failure(style, error, Message::new(), redactor),
        }];
    };
    let code = Code::ReviewInvalid;
    let mut lines: Vec<Message> = base
        .diagnostics
        .iter()
        .map(|diagnostic| line(base.commit, diagnostic))
        .collect();
    if style.mode == Mode::Plain {
        if let Some(last) = lines.pop() {
            lines.push(with_hint(base.hint, last));
        }
        return lines
            .into_iter()
            .map(|line| style.block(code, line, redactor))
            .collect();
    }
    let detail = lines
        .into_iter()
        .reduce(|detail, line| detail.line_feed(LineFeeds::Keep).append(line))
        .unwrap_or_default();
    vec![match base.hint {
        Some(hint) => ErrorBlock {
            code,
            text: style.error_with_recovery(code, detail, hint, redactor),
        },
        None => style.block(code, detail, redactor),
    }]
}

/// The reason of the `Changes unavailable` line of Serve: the text of the first
/// diagnostic. Only plain mode adds the scripts hint, because the rich error block
/// shows it.
pub(crate) fn serve_reason(error: &Error, mode: Mode) -> Message {
    let Some(base) = failure_of(error) else {
        return failure_detail(error, mode);
    };
    let detail = base
        .diagnostics
        .into_iter()
        .next()
        .map_or_else(Message::new, |diagnostic| diagnostic.message);
    let hint = base.hint.filter(|_| mode == Mode::Plain);
    with_hint(hint, commit_prefix(base.commit).append(detail))
}

fn commit_prefix(commit: &str) -> Message {
    Message::new()
        .fixed(fixed!("base "))
        .input(commit)
        .fixed(fixed!(": "))
}

/// The diagnostics of the cause. Each one keeps the crate tags of the errors around it as
/// text that does not print, so the redactor still matches a secret that starts in them.
fn details(error: &Error, tags: Message) -> Vec<ChangeDiagnostic> {
    let tags = with_crate_tag(tags, error);
    let diagnostic = |code, message| ChangeDiagnostic {
        code,
        message: tags.clone().append(message),
    };
    match error {
        Error::Base { source, .. } => details(source, tags),
        Error::Catalogue {
            source: CatalogueError::Invalid { issues, .. },
        } => issues
            .iter()
            .map(|issue| diagnostic(Code::BuildInvalid, issue_text(issue, Code::BuildInvalid)))
            .collect(),
        Error::Catalogue {
            source: CatalogueError::Config(issue),
        } => vec![diagnostic(
            Code::ConfigInvalid,
            issue_text(issue, Code::ConfigInvalid),
        )],
        Error::Catalogue {
            source: CatalogueError::Runtime { source, .. },
        } => {
            let runtime = render_errors::runtime(source);
            vec![diagnostic(runtime.code, runtime.message)]
        }
        Error::Catalogue {
            source: source @ CatalogueError::Internal(cause),
        } if let Some(path) = changes_policy::base_changed(cause) => vec![diagnostic(
            Code::BuildInvalid,
            render_errors::base_changed(&source.text(), path),
        )],
        Error::Graph { source } => render_errors::diagnostics(source)
            .into_iter()
            .map(|failure| diagnostic(failure.code, failure.message))
            .collect(),
        Error::Git {
            source: conversion @ GitError::Conversion { path, source },
        } => {
            let tag = leading_tag(&plain(&conversion.to_string()));
            let message = Message::new().left_out_text(&tag);
            vec![diagnostic(
                Code::BuildInvalid,
                unconverted(message, path, source),
            )]
        }
        _ => vec![ChangeDiagnostic {
            code: Code::BuildInvalid,
            message: Message::new().text(&without_prefixes(&error.text())),
        }],
    }
}

fn limit(error: &Error, tags: Message) -> Option<Message> {
    let tags = with_crate_tag(tags, error);
    match error {
        Error::Limit { path, source } => {
            Some(at_path(tags, path).text(&plain(&source.to_string())))
        }
        Error::Base { source, .. } => limit(source, tags),
        Error::SourceFailure { source } => limit(source, tags),
        _ => None,
    }
}

/// A base file that Git could not convert. The text leaves out what a filter or Git
/// wrote to stderr.
fn unconverted(tags: Message, path: &str, source: &GitError) -> Message {
    let message = at_path(tags, path);
    match source {
        GitError::CommandFailed { status, .. } => command_failed(message, source, *status),
        _ => message.text(&plain(&source.to_string())),
    }
}

fn with_crate_tag(tags: Message, error: &Error) -> Message {
    tags.left_out_text(&leading_tag(&error.text()))
}

fn at_path(tags: Message, path: &str) -> Message {
    tags.input(path).fixed(fixed!(": "))
}
