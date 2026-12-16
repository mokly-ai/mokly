//! Check the redacted launch reason in Host's failed state.

use std::io;
use std::pin::pin;
use std::sync::{Arc, Mutex};
use std::task::Poll;

use futures_util::poll;
use serde_json::Value;
use tokio::sync::mpsc;
use unimock::{MockFn, Unimock, matching};

use crate::connect::lines::{Output, Reporter};
use crate::connect::serve::launch::{LaunchError, ServeLauncherMock};
use crate::connect::stop::Stop;
use crate::host::protocol_capture::Capture;
use crate::host::run::{HostRun, Services};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::run_fixture::{Fixture, prepared};

#[tokio::test(start_paused = true)]
async fn host_launch_failure_reports_a_redacted_utf8_bounded_reason() {
    let output = Capture::default();
    let (fixture, _starts) = Fixture::new(&output);
    let padding = "x".repeat(65_513);
    let reason = format!("launch-secret\x1b\n{padding}éoutside");
    let launcher = Unimock::new(
        ServeLauncherMock::start
            .next_call(matching!(_, _, _, _))
            .answers_arc(Arc::new(move |_, _, _, _, _| {
                Err(LaunchError::Spawn(io::Error::other(reason.clone())))
            })),
    );
    let diagnostic = Arc::new(Diagnostic::default());
    let reporter = Arc::new(Reporter::new(
        diagnostic.clone(),
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default().with_secret(Some("launch-secret")),
    ));
    let services = Services {
        launcher: &launcher,
        reporter: &reporter,
        ..fixture.services()
    };
    let (_send, input) = mpsc::channel(1);
    let stop = Stop::default();
    let prepared = prepared();
    let mut run = pin!(services.run(&prepared, input, Box::new(output.clone()), &stop));
    assert_eq!(poll!(&mut run), Poll::Pending);

    let lines = output.take();
    let status: Value = serde_json::from_str(lines.last().unwrap()).unwrap();
    assert_eq!(status["state"].as_str(), Some("failed"));
    assert_eq!(status["retryInSeconds"].as_u64(), Some(1));
    let expected = format!(r"[redacted]\u001b\u000a{padding}");
    let message = status["message"].as_str().unwrap();
    assert_eq!(message.len(), 65_535);
    assert!(
        message == expected,
        "the reason must be redacted before it is cut"
    );
    let expected_warning =
        format!("! Serve could not start: {expected}éoutside. Retrying in 1 s.\n");
    assert!(
        diagnostic.0.lock().unwrap().as_slice() == [expected_warning],
        "the launch warning must still include the redacted reason",
    );
    stop.request();
    assert_eq!(poll!(&mut run), Poll::Ready(0));
}

#[derive(Default)]
struct Diagnostic(Mutex<Vec<String>>);

impl Output for Diagnostic {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}
