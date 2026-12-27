//! The typed text of a cause in the `MOKLY_DIAGNOSTIC=1` cause chain. Its parts
//! tell a line feed of the layout from a line feed of a value.

use std::error::Error;

use mokly_catalogue::error::{self as catalogue, CatalogueError};
use mokly_catalogue::globs::GlobError;
use mokly_cli::redaction::LineFeeds;
use mokly_compare::error as compare;
use mokly_css::error::{self as css, CssError};
use mokly_graph::error::{self as graph, GraphError};
use mokly_html::error::{self as html, HtmlError};
use mokly_model::detail_encoding::EncodeError;
use mokly_model::error::{self as model, ModelError};
use mokly_model::message_text::MessageText;
use mokly_model::output::upload_fields::FieldError;
use mokly_model::runtime_diagnostic::RuntimeDiagnostic;
use mokly_sidecar::error as sidecar;
use mokly_static::error as output;

type Cause = dyn Error + 'static;

/// The text of a cause with typed parts, and how the line feeds of its values
/// print. The text of the consumer's tools can hold a JavaScript stack, so its
/// line feeds stay line breaks. A line feed of another value, such as a path,
/// is escaped. A cause without typed parts gives nothing.
pub(super) fn typed(cause: &Cause) -> Option<(MessageText, LineFeeds)> {
    if let Some(diagnostic) = find::<RuntimeDiagnostic>(cause) {
        return Some((diagnostic.text(), LineFeeds::Keep));
    }
    if let Some(failure) = find::<sidecar::Error>(cause) {
        let feeds = match failure {
            sidecar::Error::Remote { .. } => LineFeeds::Keep,
            _ => LineFeeds::Escape,
        };
        return Some((failure.text(), feeds));
    }
    let text = text(cause, FieldError::text)
        .or_else(|| text(cause, output::Error::text))
        .or_else(|| text(cause, output::InternalError::text))
        .or_else(|| text(cause, compare::Error::text))
        .or_else(|| text(cause, compare::InternalError::text))
        .or_else(|| text(cause, CatalogueError::text))
        .or_else(|| text(cause, catalogue::InternalError::text))
        .or_else(|| text(cause, GlobError::text))
        .or_else(|| text(cause, GraphError::text))
        .or_else(|| text(cause, graph::InternalError::text))
        .or_else(|| text(cause, HtmlError::text))
        .or_else(|| text(cause, html::InternalError::text))
        .or_else(|| text(cause, CssError::text))
        .or_else(|| text(cause, css::InternalError::text))
        .or_else(|| text(cause, ModelError::text))
        .or_else(|| text(cause, model::InternalError::text))
        .or_else(|| text(cause, EncodeError::text))?;
    Some((text, LineFeeds::Escape))
}

/// The cause as an error of the type `T`, also when its parent boxes it.
pub(super) fn find<T: Error + 'static>(cause: &Cause) -> Option<&T> {
    cause
        .downcast_ref::<T>()
        .or_else(|| cause.downcast_ref::<Box<T>>().map(Box::as_ref))
}

/// The text of the cause when it is an error of the type `T`.
fn text<T: Error + 'static>(cause: &Cause, text: fn(&T) -> MessageText) -> Option<MessageText> {
    find(cause).map(text)
}
