//! Capture the log events of one blocking call as JSON values.
//!
//! While only one dispatcher is registered, `tracing` computes the interest of a newly hit
//! callsite from the hitting thread's default alone, so a parallel test without a capture can
//! cache "never" for an event. A process-wide idle dispatcher keeps two dispatchers registered,
//! so every interest rebuild consults the live capture.

use std::io::{self, Write};
use std::sync::{Arc, LazyLock, Mutex};

use serde_json::{Value, json};
use tracing::{Dispatch, Level};
use tracing_subscriber::fmt::MakeWriter;

#[derive(Clone, Default)]
struct Lines(Arc<Mutex<Vec<u8>>>);

impl Write for Lines {
    fn write(&mut self, bytes: &[u8]) -> io::Result<usize> {
        self.0.lock().unwrap().extend_from_slice(bytes);
        Ok(bytes.len())
    }

    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}

impl<'a> MakeWriter<'a> for Lines {
    type Writer = Self;

    fn make_writer(&'a self) -> Self {
        self.clone()
    }
}

static IDLE: LazyLock<Dispatch> =
    LazyLock::new(|| Dispatch::new(tracing_subscriber::fmt().with_writer(io::sink).finish()));

/// Run `call`, and return its result with each event of every level as its level and fields.
pub(super) fn logged<T>(call: impl FnOnce() -> T) -> (T, Vec<Value>) {
    LazyLock::force(&IDLE);
    let lines = Lines::default();
    let subscriber = tracing_subscriber::fmt()
        .json()
        .without_time()
        .with_target(false)
        .with_max_level(Level::TRACE)
        .with_writer(lines.clone())
        .finish();
    let result = tracing::subscriber::with_default(subscriber, call);
    let text = String::from_utf8(lines.0.lock().unwrap().clone()).unwrap();
    let events = text
        .lines()
        .map(|line| {
            let event: Value = serde_json::from_str(line).unwrap();
            json!({"level": event["level"], "fields": event["fields"]})
        })
        .collect();
    (result, events)
}
