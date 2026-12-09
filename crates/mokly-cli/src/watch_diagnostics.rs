//! Watched catalogue issues keep one source coordinate and one diagnostic code.

use mokly_catalogue::diagnostic::Issue;
use mokly_catalogue::error::CatalogueError;
use mokly_model::fixed;

use crate::build::BuildError;
use crate::build_output;
use crate::computed_labels::CatalogueCode;
use crate::output::Style;
use crate::redaction::{LineFeeds, Message, Redactor, SafeText};
use crate::render_errors;

/// Render source issues in the watched failure layout without an outer build code.
pub fn diagnostics(style: &Style, failure: &BuildError, redactor: &Redactor) -> SafeText {
    match failure {
        BuildError::Catalogue {
            source: CatalogueError::Invalid { issues, .. },
        } => issues
            .iter()
            .map(|issue| redactor.redact(&issue_line(issue).fixed(fixed!("\n"))))
            .collect(),
        _ => build_output::failure_diagnostics(style, failure, redactor),
    }
}

/// One issue in the watched layout: its location and entry path, then its
/// own code and message on the same line. The fixed words of the message stay
/// fixed, and its values are input.
fn issue_line(issue: &Issue) -> Message {
    let mut prefix = Message::new();
    if !issue.message_has_location {
        prefix = issue.location.as_ref().map_or_else(Message::new, |source| {
            render_errors::location(source, LineFeeds::Escape)
        });
        if let Some(entry) = &issue.entry_path {
            if !prefix.is_empty() {
                prefix = prefix.fixed(fixed!(" "));
            }
            prefix = prefix.fixed(fixed!("(")).input(entry).fixed(fixed!(")"));
        }
        if !prefix.is_empty() {
            prefix = prefix.fixed(fixed!(" "));
        }
    }
    prefix
        .fixed(fixed!("[mokly/"))
        .computed(CatalogueCode(issue.code))
        .fixed(fixed!("] "))
        .text(&issue.message)
}

#[cfg(test)]
#[path = "_tests_/watch_diagnostics_tests.rs"]
mod watch_diagnostics_tests;
