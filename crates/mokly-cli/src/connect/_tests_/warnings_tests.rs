//! Verify the trace filter and redaction across a reporter swap.

use std::sync::{Arc, Mutex};

use tracing::subscriber::with_default;
use tracing_subscriber::{Registry, layer::SubscriberExt};

use crate::connect::lines::Output;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};
use crate::warnings::WarningLayer;

use super::{Reporter, WarningSink};

#[derive(Default)]
struct Recorded(Mutex<Vec<String>>);

impl Output for Recorded {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}

#[test]
fn connect_redacts_runner_and_mokly_warnings_across_reporter_swap() {
    let output = Arc::new(Recorded::default());
    let code = "connect-code+";
    let reporter = |token| {
        Arc::new(Reporter::new(
            output.clone(),
            Style {
                mode: Mode::Plain,
                ascii: true,
                color: false,
                columns: 80,
            },
            Redactor::default()
                .with_secret(Some(code))
                .with_secret(token),
        ))
    };
    let sink = WarningSink::new(reporter(None));
    let subscriber = Registry::default().with(WarningLayer::new(Arc::new(sink.clone())));
    with_default(subscriber, || {
        tracing::warn!(target: "mokly_link", "Exchange uses {code}");
        sink.replace(reporter(Some("first-link+")));
        tracing::warn!(target: "runner_core", token = "first-link+", "Runner uses {code}");
        sink.replace(reporter(Some("second-link+")));
        tracing::warn!(target: "mokly_platform", token = "second-link+", "Mokly uses {code}");
        tracing::error!(target: "runner_cli", "Runner could not connect");
        tracing::error!(target: "mokly_catalogue::config", error = %"Ignore this error");
        tracing::info!(target: "runner_core", "Ignore this");
        tracing::warn!(target: "hyper", "Ignore this too");
    });
    assert_eq!(
        *output.0.lock().unwrap(),
        [
            "! Exchange uses [redacted]\n",
            "! Runner uses [redacted] token=[redacted]\n",
            "! Mokly uses [redacted] token=[redacted]\n",
            "! Runner could not connect\n",
        ]
    );
}
