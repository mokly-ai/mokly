//! Capture the log events of one blocking call as JSON values.

use std::io::{self, Write};
use std::sync::{Arc, Mutex};

use mokly_test_support::subscriber::with_default;
use serde_json::{Value, json};
use tracing::Level;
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

/// Run `call`, and return its result with each event of every level as its level and fields.
pub(super) fn logged<T>(call: impl FnOnce() -> T) -> (T, Vec<Value>) {
    let lines = Lines::default();
    let subscriber = tracing_subscriber::fmt()
        .json()
        .without_time()
        .with_target(false)
        .with_max_level(Level::TRACE)
        .with_writer(lines.clone())
        .finish();
    let result = with_default(subscriber, call);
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
