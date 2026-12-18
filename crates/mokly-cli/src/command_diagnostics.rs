//! Optional diagnostics show retained causes and supplied JavaScript stack text.

use std::env;
use std::error::Error;
use std::path::Path;

use mokly_cli::build::BuildError;
use mokly_cli::publication;
use mokly_cli::redaction::{Message, Redactor, SafeText};
use mokly_cli::static_errors::display_path;
use mokly_cli::static_errors::without_prefixes;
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
    let mut output = Message::from(fixed!("Diagnostic causes:\n"));
    let mut pending = vec![error];
    while let Some(cause) = pending.pop() {
        let combined = match cause.downcast_ref::<BuildError>() {
            Some(BuildError::Comparison {
                base_ref, source, ..
            }) => {
                pending.push(source.as_ref());
                Some(
                    Message::new()
                        .fixed(fixed!("Comparison against base "))
                        .input(format!("{base_ref:?}"))
                        .fixed(fixed!(" failed")),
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
            output = output
                .fixed(fixed!("  "))
                .append(context)
                .fixed(fixed!("\n"));
            continue;
        }
        let message = without_prefixes(&cause.to_string());
        let current: Option<&(dyn Error + 'static)> =
            match cause.downcast_ref::<publication::error::Error>() {
                Some(publication::error::Error::Build { failure }) => Some(failure.as_ref()),
                _ => cause.source(),
            };
        if let Some(source) = current {
            pending.push(source);
        }
        let nested = current.map(|source| without_prefixes(&source.to_string()));
        let detail = nested
            .as_ref()
            .and_then(|nested| message.strip_suffix(nested))
            .unwrap_or(&message)
            .trim_end_matches([':', ' ']);
        for line in detail.lines() {
            output = output.fixed(fixed!("  ")).input(line).fixed(fixed!("\n"));
        }
    }
    redactor.redact(&output)
}

/// A context line that names a retained recovery path, as input.
fn retained(context: Fixed, path: &Path) -> Message {
    Message::new().fixed(context).input(display_path(path))
}

#[cfg(test)]
#[path = "_tests_/command_diagnostics_tests.rs"]
mod tests;
