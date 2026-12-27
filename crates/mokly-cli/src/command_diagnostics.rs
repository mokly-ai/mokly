//! Optional diagnostics show retained causes and supplied JavaScript stack text.

use std::env;
use std::error::Error;
use std::path::Path;

use mokly_catalogue::error::CatalogueError;
use mokly_cli::build::{self, BuildError};
use mokly_cli::cause_lines::{cause_lines, typed_cause_lines};
use mokly_cli::publication;
use mokly_cli::redaction::{Chain, Message, Redactor, SafeText};
use mokly_graph::error::GraphError;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_static::error;
use mokly_static::error_text;

use crate::cause_text;
use crate::terminal::Terminal;

pub(super) fn emit(error: &(dyn Error + 'static), terminal: &dyn Terminal, redactor: &Redactor) {
    if env::var("MOKLY_DIAGNOSTIC").ok().as_deref() == Some("1") {
        terminal.stderr(&causes(error, redactor));
    }
}

fn causes(error: &(dyn Error + 'static), redactor: &Redactor) -> SafeText {
    let output =
        Message::from(fixed!("Diagnostic causes:\n")).chain(chain(error, &error.to_string()));
    redactor.redact(&output)
}

/// The text of a failure as the chain prints it: its lines, then the text of
/// its nested error. When its text does not end with the text of the nested
/// error, the nested error prints beside its text. `whole` is the outer text
/// that holds the text of the failure. A catalogue diagnostic prints as the
/// adapter failure that it describes, whose text holds the crate tag of its
/// producer.
fn chain(error: &(dyn Error + 'static), whole: &str) -> Chain {
    if let Some(chain) = combined(error, whole) {
        return chain;
    }
    if let Some(CatalogueError::Runtime {
        cause: Some(cause), ..
    }) = error.downcast_ref()
    {
        return chain(cause.as_ref(), &cause.to_string());
    }
    let source: Option<&(dyn Error + 'static)> =
        match error.downcast_ref::<publication::error::Error>() {
            Some(publication::error::Error::Build { failure }) => Some(failure.as_ref()),
            _ => error.source(),
        };
    let nested = source.map(|source| source.to_string());
    let text = match cause_text::typed(error) {
        Some((text, feeds)) => typed_cause_lines(&text, feeds, nested.as_deref()),
        None => cause_lines(&error.to_string(), nested.as_deref()),
    };
    let lines = text.lines.iter().map(|line| Message::new().text(line));
    let own = Chain::new().lines(lines).cut(text.cut);
    match source {
        Some(source) if text.nested => own.append(chain(source, whole)),
        Some(source) => own.aside(chain(source, &source.to_string())),
        None => own,
    }
}

/// The text of a failure that joins its errors: a line of other words, then
/// the text of each error. Each cut text holds the words of the failure's
/// `Display` text at that place, so together with the texts of its errors the
/// chain holds the whole `Display` text.
fn combined(error: &(dyn Error + 'static), whole: &str) -> Option<Chain> {
    if let Some(failure) = error.downcast_ref::<BuildError>() {
        return match failure {
            BuildError::Comparison {
                base_ref, source, ..
            } => Some(
                Chain::new()
                    .cut(tag(build::TAG).input(build::COMPARISON))
                    .heading(fixed!("Comparison against base "))
                    .lines([Message::new()
                        .fixed(fixed!("\""))
                        .escaped_input(base_ref, Escape::Debug)
                        .fixed(fixed!("\""))
                        .fixed(build::COMPARISON_FAILED)])
                    .cut(MessageText::new().input(build::COMPARISON_CAUSE))
                    .append(chain(source.as_ref(), whole)),
            ),
            BuildError::Shutdown { primary, shutdown } => Some(
                context(fixed!("Render shutdown failed").into())
                    .cut(tag(build::TAG))
                    .append(chain(primary.as_ref(), whole))
                    .cut(MessageText::new().input(build::SHUTDOWN_FAILED))
                    .append(chain(shutdown.as_ref(), whole)),
            ),
            BuildError::Cleanup {
                primary,
                cleanup,
                path,
            } => Some(
                context(
                    Message::new()
                        .fixed(fixed!("Output cleanup failed; retained recovery path "))
                        .input(path.to_string_lossy()),
                )
                .cut(tag(build::TAG))
                .append(chain(primary.as_ref(), whole))
                .cut(MessageText::new().input(build::CLEANUP_FAILED))
                .append(chain(cleanup.as_ref(), whole)),
            ),
            _ => None,
        };
    }
    if let Some(attempt @ GraphError::Attempt { failures, .. }) = cause_text::find(error) {
        let tag = attempt.text().parts().first().cloned();
        let start = tag
            .into_iter()
            .fold(MessageText::new(), MessageText::left_out);
        return Some(failures.iter().enumerate().fold(
            Chain::new().cut(start),
            |lines, (index, failure)| {
                let lines = match index {
                    0 => lines,
                    _ => lines.cut(fixed!("\n").into()),
                };
                lines.append(chain(failure, whole))
            },
        ));
    }
    let failure = error.downcast_ref::<error::Error>()?;
    match failure {
        error::Error::Recovery {
            primary,
            cleanup,
            path,
        } => Some(
            context(retained(
                fixed!("Output recovery failed; retained recovery path "),
                failure,
                path,
                whole,
            ))
            .cut(tag(error_text::TAG))
            .append(chain(primary.as_ref(), whole))
            .cut(MessageText::new().input(error_text::RECOVERY_FAILED))
            .append(chain(cleanup.as_ref(), whole))
            .cut(
                MessageText::new()
                    .input(error_text::RETAINED_PATH)
                    .input(path.display())
                    .input(error_text::PATH_END),
            ),
        ),
        error::Error::Installed { source, path } => Some(
            context(retained(
                fixed!("The new site is installed; cleanup failed; retained recovery path "),
                failure,
                path,
                whole,
            ))
            .cut(tag(error_text::TAG).input(error_text::INSTALLED))
            .append(chain(source.as_ref(), whole))
            .cut(
                MessageText::new()
                    .input(error_text::REMAINING_PATH)
                    .input(path.display())
                    .input(error_text::PATH_END),
            ),
        ),
        _ => None,
    }
}

/// A chain that starts with a context line beside the text of its failure.
fn context(line: Message) -> Chain {
    Chain::new().aside(Chain::new().lines([line]))
}

/// The crate tag at the start of a failure's text, which does not print.
fn tag(tag: Fixed) -> MessageText {
    MessageText::new().left_out(MessagePart::Fixed(tag))
}

/// A context line that names a retained recovery path, as input. The text of
/// the failure ends with the path and a full stop. The rest of the whole text
/// stands around the path as text that does not print, so a secret that spans
/// the path matches.
fn retained(context: Fixed, failure: &error::Error, path: &Path, whole: &str) -> Message {
    let text = failure.to_string();
    let (start, end) = whole.split_once(text.as_str()).unwrap_or_default();
    let own = text
        .strip_suffix(&format!("{}{}", path.display(), error_text::PATH_END))
        .unwrap_or_default();
    Message::new()
        .fixed(context)
        .text(&unprinted(format!("{start}{own}")))
        .input(path.to_string_lossy())
        .text(&unprinted(format!(".{end}")))
}

/// Input that does not print.
fn unprinted(text: String) -> MessageText {
    MessageText::new().left_out(MessagePart::Input(text))
}

#[cfg(test)]
#[path = "_tests_/command_diagnostics_tests.rs"]
mod tests;

#[cfg(test)]
#[path = "_tests_/cause_chain_tests.rs"]
mod cause_chain_tests;

#[cfg(test)]
#[path = "_tests_/combined_failure_tests.rs"]
mod combined_failure_tests;

#[cfg(test)]
#[path = "_tests_/typed_causes_tests.rs"]
mod typed_causes_tests;
