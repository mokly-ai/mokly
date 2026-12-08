//! Connect status and warning lines keep Mokly's words and numbers for a
//! short code, and still redact the input in them.

use std::io;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::{Lines, Output, Reporter};

#[test]
fn status_lines_keep_mokly_words_and_numbers_for_a_short_code_and_redact_input() {
    let cases = [
        StatusCase {
            name: "linked",
            code: "e",
            write: |lines| lines.linked("https://viewer.example/e"),
            expected: "Mokly connect linked: https://vi[redacted]w[redacted]r.[redacted]xampl[redacted]/[redacted]\n",
        },
        StatusCase {
            name: "reconnecting",
            code: "5",
            write: |lines| lines.reconnecting(Duration::from_secs(5)),
            expected: "Mokly connect reconnecting in 5 s\n",
        },
    ];
    for case in cases {
        let output = Recorded::default();
        let redactor = Redactor::default().with_secret(Some(case.code));
        (case.write)(Lines {
            output: &output,
            style: &plain(),
            redactor: &redactor,
        });
        assert_eq!(
            *output.0.lock().unwrap(),
            [Line::Stdout(case.expected.into())],
            "{}",
            case.name
        );
    }
}

#[test]
fn warning_lines_keep_mokly_words_for_a_short_code_and_redact_input() {
    let output = Arc::new(Recorded::default());
    let reporter = Reporter::new(
        output.clone(),
        plain(),
        Redactor::default().with_secret(Some("e")),
    );
    reporter.child_end_failed(&io::Error::other("kill failed"));
    assert_eq!(
        *output.0.lock().unwrap(),
        [Line::Stderr(
            "! A child process could not be ended: kill fail[redacted]d.\n".into()
        )]
    );
}

/// One status line: the code that the redactor hides, the line that the
/// command writes, and the line that the terminal must show.
struct StatusCase {
    name: &'static str,
    code: &'static str,
    write: fn(Lines<'_>),
    expected: &'static str,
}

fn plain() -> Style {
    Style {
        mode: Mode::Plain,
        color: false,
        ascii: false,
        columns: 80,
    }
}

/// One line that the command wrote, with its stream.
#[derive(Debug, Eq, PartialEq)]
enum Line {
    Stdout(String),
    Stderr(String),
}

#[derive(Default)]
struct Recorded(Mutex<Vec<Line>>);

impl Output for Recorded {
    fn stdout(&self, text: &SafeText) {
        self.0.lock().unwrap().push(Line::Stdout(text.to_string()));
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(Line::Stderr(text.to_string()));
    }
}
