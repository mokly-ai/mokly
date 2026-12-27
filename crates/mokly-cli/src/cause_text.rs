//! The text of a cause in the `MOKLY_DIAGNOSTIC=1` cause chain. The parts of
//! a typed text tell a line feed of the layout from a line feed of a value.

use std::error::Error;

use mokly_catalogue::error::{self as catalogue, CatalogueError};
use mokly_catalogue::globs::GlobError;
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

/// The text of a cause: its typed text, or the `Display` text of an error
/// without typed parts as one input, whose line feeds stay line breaks because
/// nothing tells them apart.
pub(super) fn text(cause: &Cause) -> MessageText {
    typed(cause, RuntimeDiagnostic::text)
        .or_else(|| typed(cause, sidecar::Error::text))
        .or_else(|| typed(cause, FieldError::text))
        .or_else(|| typed(cause, output::Error::text))
        .or_else(|| typed(cause, output::InternalError::text))
        .or_else(|| typed(cause, compare::Error::text))
        .or_else(|| typed(cause, compare::InternalError::text))
        .or_else(|| typed(cause, CatalogueError::text))
        .or_else(|| typed(cause, catalogue::InternalError::text))
        .or_else(|| typed(cause, GlobError::text))
        .or_else(|| typed(cause, GraphError::text))
        .or_else(|| typed(cause, graph::InternalError::text))
        .or_else(|| typed(cause, HtmlError::text))
        .or_else(|| typed(cause, html::InternalError::text))
        .or_else(|| typed(cause, CssError::text))
        .or_else(|| typed(cause, css::InternalError::text))
        .or_else(|| typed(cause, ModelError::text))
        .or_else(|| typed(cause, model::InternalError::text))
        .or_else(|| typed(cause, EncodeError::text))
        .unwrap_or_else(|| MessageText::new().input_lines(cause))
}

/// The text of the cause when it is an error of the type `T`, also when its
/// parent boxes it.
fn typed<T: Error + 'static>(cause: &Cause, text: fn(&T) -> MessageText) -> Option<MessageText> {
    cause
        .downcast_ref::<T>()
        .or_else(|| cause.downcast_ref::<Box<T>>().map(Box::as_ref))
        .map(text)
}
