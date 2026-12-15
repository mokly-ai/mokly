//! Write the tracing warnings of the Mokly and agent runner libraries as
//! warning lines, for each command that installs the layer.

use std::fmt::{self, Write};
use std::sync::Arc;

use tracing::field::{Field, Visit};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;
use tracing_subscriber::layer::Context;

/// Writes each warning that the layer forwards.
pub trait Warnings: Send + Sync {
    /// Write `text` as one warning line.
    fn warning(&self, text: &str);
}

/// Print WARN and ERROR events with a message from Mokly and agent runner libraries.
///
/// An event with no message, such as the ERROR event of
/// `#[tracing::instrument(err)]`, repeats an error that its function returns.
/// The caller prints that error, so the layer skips the event.
pub struct WarningLayer {
    warnings: Arc<dyn Warnings>,
}

impl WarningLayer {
    /// Forward matching events to `warnings`.
    pub fn new(warnings: Arc<dyn Warnings>) -> Self {
        Self { warnings }
    }
}

impl<S: Subscriber> Layer<S> for WarningLayer {
    fn on_event(&self, event: &Event<'_>, _: Context<'_, S>) {
        let metadata = event.metadata();
        let target = metadata.target();
        if matches!(*metadata.level(), Level::WARN | Level::ERROR)
            && (target.starts_with("runner_") || target.starts_with("mokly_"))
            && metadata.fields().field("message").is_some()
        {
            let mut fields = Fields::default();
            event.record(&mut fields);
            fields.message.push_str(&fields.extra);
            self.warnings.warning(&fields.message);
        }
    }
}

#[derive(Default)]
struct Fields {
    message: String,
    extra: String,
}

impl Fields {
    fn record(&mut self, field: &Field, value: fmt::Arguments<'_>) {
        if field.name() == "message" {
            let _ = self.message.write_fmt(value);
        } else {
            let _ = write!(self.extra, " {}={value}", field.name());
        }
    }
}

impl Visit for Fields {
    fn record_debug(&mut self, field: &Field, value: &dyn fmt::Debug) {
        self.record(field, format_args!("{value:?}"));
    }

    fn record_str(&mut self, field: &Field, value: &str) {
        self.record(field, format_args!("{value}"));
    }
}
