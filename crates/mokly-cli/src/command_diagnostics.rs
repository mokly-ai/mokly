//! Optional diagnostics show retained causes and supplied JavaScript stack text.

use std::env;
use std::error::Error;
use std::path::Path;

use mokly_cli::build::BuildError;
use mokly_cli::cause_lines::cause_lines;
use mokly_cli::publication;
use mokly_cli::redaction::{Block, Message, Redactor, SafeText};
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use mokly_static::error;

use crate::terminal::Terminal;

pub(super) fn emit(error: &(dyn Error + 'static), terminal: &dyn Terminal, redactor: &Redactor) {
    if env::var("MOKLY_DIAGNOSTIC").ok().as_deref() == Some("1") {
        terminal.stderr(&causes(error, redactor));
    }
}

fn causes(error: &(dyn Error + 'static), redactor: &Redactor) -> SafeText {
    let mut blocks: Vec<Block> = Vec::new();
    let mut pending = vec![error];
    while let Some(cause) = pending.pop() {
        let combined = match cause.downcast_ref::<BuildError>() {
            Some(BuildError::Comparison {
                base_ref, source, ..
            }) => {
                pending.push(source.as_ref());
                Some(
                    Message::new()
                        .fixed(fixed!("Comparison against base \""))
                        .escaped_input(base_ref, Escape::Debug)
                        .fixed(fixed!("\" failed")),
                )
            }
            Some(BuildError::Shutdown { primary, shutdown }) => {
                pending.push(shutdown.as_ref());
                pending.push(primary.as_ref());
                Some(Message::from(fixed!("Render shutdown failed")))
            }
            Some(BuildError::Cleanup {
                primary,
                cleanup,
                path,
            }) => {
                pending.push(cleanup.as_ref());
                pending.push(primary.as_ref());
                Some(retained(
                    fixed!("Output cleanup failed; retained recovery path "),
                    path,
                ))
            }
            _ => match cause.downcast_ref::<error::Error>() {
                Some(error::Error::Recovery {
                    primary,
                    cleanup,
                    path,
                }) => {
                    pending.push(cleanup.as_ref());
                    pending.push(primary.as_ref());
                    Some(retained(
                        fixed!("Output recovery failed; retained recovery path "),
                        path,
                    ))
                }
                Some(error::Error::Installed { source, path }) => {
                    pending.push(source.as_ref());
                    Some(retained(
                        fixed!(
                            "The new site is installed; cleanup failed; retained recovery path "
                        ),
                        path,
                    ))
                }
                _ => None,
            },
        };
        if let Some(context) = combined {
            blocks.push(Block::new([context]));
            continue;
        }
        let current: Option<&(dyn Error + 'static)> =
            match cause.downcast_ref::<publication::error::Error>() {
                Some(publication::error::Error::Build { failure }) => Some(failure.as_ref()),
                _ => cause.source(),
            };
        if let Some(source) = current {
            pending.push(source);
        }
        let nested = current.map(|source| source.to_string());
        let text = cause_lines(&cause.to_string(), nested.as_deref());
        if !text.lines.is_empty() {
            let lines = text.lines.iter().map(|line| Message::new().text(line));
            blocks.push(Block::new(lines).with_cut(text.cut, text.nested));
        } else if !text.nested
            && let Some(outer) = blocks.last_mut()
        {
            outer.end_chain();
        }
    }
    let output = Message::from(fixed!("Diagnostic causes:\n")).blocks(blocks);
    redactor.redact(&output)
}

/// A context line that names a retained recovery path, as input.
fn retained(context: Fixed, path: &Path) -> Message {
    Message::new().fixed(context).input(path.to_string_lossy())
}

#[cfg(test)]
#[path = "_tests_/command_diagnostics_tests.rs"]
mod tests;
