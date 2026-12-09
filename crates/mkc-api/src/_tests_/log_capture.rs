//! Capture the fields of each tracing event that a closure writes on this thread.

#![allow(clippy::unwrap_used)]

use std::collections::BTreeMap;
use std::fmt;
use std::sync::{Arc, Mutex};

use tracing::field::{Field, Visit};
use tracing::{Event, Subscriber};
use tracing_subscriber::layer::{Context, Layer, SubscriberExt};

/// The fields of one event, by name, as debug text.
pub(crate) type Fields = BTreeMap<&'static str, String>;

/// Run `work` and return the fields of every event that it wrote.
pub(crate) fn capture(work: impl FnOnce()) -> Vec<Fields> {
    let logs = Logs::default();
    let subscriber = tracing_subscriber::registry().with(logs.clone());
    tracing::subscriber::with_default(subscriber, work);
    logs.0.lock().unwrap().clone()
}

#[derive(Clone, Default)]
struct Logs(Arc<Mutex<Vec<Fields>>>);

impl<S: Subscriber> Layer<S> for Logs {
    fn on_event(&self, event: &Event<'_>, _context: Context<'_, S>) {
        let mut fields = Recorder::default();
        event.record(&mut fields);
        self.0.lock().unwrap().push(fields.0);
    }
}

#[derive(Default)]
struct Recorder(Fields);

impl Visit for Recorder {
    fn record_debug(&mut self, field: &Field, value: &dyn fmt::Debug) {
        self.0.insert(field.name(), format!("{value:?}"));
    }
}
