//! Send Mokly and agent runner tracing warnings through Connect's redactor,
//! and share the current reporter with the warnings that outlive a borrow.

use std::fmt::{self, Write};
use std::sync::{Arc, PoisonError, RwLock};

use tracing::field::{Field, Visit};
use tracing::{Event, Level, Subscriber};
use tracing_subscriber::Layer;
use tracing_subscriber::layer::Context;

use super::lines::Reporter;
use super::own_warnings::ConnectWarning;

/// Share the current reporter before and after the code exchange.
///
/// The tracing layer, the listener task of the local origin, and the cleanup
/// after the run write through it. So each of their warnings redacts with the
/// secrets of that moment, the link token included after the exchange.
#[derive(Clone)]
pub struct WarningSink(Arc<RwLock<Arc<Reporter>>>);

impl WarningSink {
    /// Start with a reporter that knows the code.
    pub fn new(reporter: Arc<Reporter>) -> Self {
        Self(Arc::new(RwLock::new(reporter)))
    }

    /// Switch to the reporter that also knows the link token.
    pub(super) fn replace(&self, reporter: Arc<Reporter>) {
        *self.0.write().unwrap_or_else(PoisonError::into_inner) = reporter;
    }

    /// Write a warning of the command through the current redacting reporter.
    pub(super) fn warning(&self, warning: ConnectWarning<'_>) {
        self.current().warning(warning);
    }

    /// Write the text of a tracing warning through the current redacting
    /// reporter, as one input part.
    fn library_warning(&self, text: &str) {
        self.current().library_warning(text);
    }

    /// Clone the current reporter, so that no write holds the lock.
    fn current(&self) -> Arc<Reporter> {
        self.0
            .read()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }
}

/// Print WARN and ERROR events with a message from Mokly and agent runner libraries.
///
/// The message and the fields of the event are one input part, so the
/// redactor hides each secret in them and escapes their control characters.
///
/// An event with no message, such as the ERROR event of
/// `#[tracing::instrument(err)]`, repeats an error that its function returns.
/// The caller prints that error, so the layer skips the event.
pub struct WarningLayer {
    sink: WarningSink,
}

impl WarningLayer {
    /// Forward matching events to the current reporter.
    pub fn new(sink: WarningSink) -> Self {
        Self { sink }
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
            self.sink.library_warning(&fields.message);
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

#[cfg(test)]
#[path = "_tests_/warnings_tests.rs"]
mod warnings_tests;
