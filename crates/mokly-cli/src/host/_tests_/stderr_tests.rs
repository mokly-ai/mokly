//! Check drop accounting and warning delivery through a blocked stderr sink.

use std::sync::mpsc::{Receiver, Sender, channel};
use std::time::Duration;

use crate::redaction::SafeText;
use mokly_model::fixed;

use super::super::writers::Drain;
use super::Stderr;

#[test]
fn host_stderr_counts_dropped_lines_before_the_next_unit() {
    let blocked = Blocked::start();
    let mut full = SafeText::default();
    full.push_repeated(fixed!("x"), 1_048_576);
    blocked.stderr.send(&full);
    blocked.writing.recv().unwrap();
    blocked.stderr.send(&full);
    blocked
        .stderr
        .send(&fixed!("first dropped\nsecond dropped\n").into());
    blocked.stderr.send(&fixed!("dropped without LF").into());

    let output = blocked.drain();
    assert_eq!(output.len(), 3);
    assert!(output[0] == full.as_str(), "in-flight text must survive");
    assert_eq!(
        output[1],
        "! The host command dropped 3 stderr lines, because standard error was not read.\n",
    );
    assert!(
        output[2] == full.as_str(),
        "text at the waiting limit must survive"
    );
}

#[test]
fn host_stderr_drains_a_singular_warning_without_more_text() {
    let blocked = Blocked::start();
    blocked.stderr.send(&fixed!("in flight\n").into());
    blocked.writing.recv().unwrap();
    let mut too_large = SafeText::default();
    too_large.push_repeated(fixed!("x"), 1_048_577);
    blocked.stderr.send(&too_large);

    assert_eq!(
        blocked.drain(),
        [
            "in flight\n",
            "! The host command dropped 1 stderr line, because standard error was not read.\n",
        ],
    );
}

struct Blocked {
    stderr: Stderr,
    drain: Drain,
    writing: Receiver<()>,
    release: Sender<()>,
    output: Receiver<String>,
}

impl Blocked {
    fn start() -> Self {
        let (entered, writing) = channel();
        let (release, released) = channel();
        let (capture, output) = channel();
        let mut released = Some(released);
        let (stderr, drain) = Stderr::start(move |text| {
            if let Some(released) = released.take() {
                entered.send(()).unwrap();
                if released.recv().is_err() {
                    return;
                }
            }
            capture.send(text.to_string()).unwrap();
        })
        .unwrap();
        Self {
            stderr,
            drain,
            writing,
            release,
            output,
        }
    }

    fn drain(self) -> Vec<String> {
        assert!(
            !self.drain.finish(Duration::ZERO),
            "writer is still blocked"
        );
        self.release.send(()).unwrap();
        self.output.into_iter().collect()
    }
}
