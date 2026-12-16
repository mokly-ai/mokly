//! Verify the request limit and recovery on a buffered in-memory stream.

use std::io::{self, BufRead, BufReader, Cursor, Read};
use std::sync::{Arc, Mutex};

use tokio::sync::mpsc;

use crate::connect::lines::{Output, Reporter};
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

use super::forward;

#[test]
fn host_input_skips_overlong_lines_and_warns_once_per_line() {
    let accepted = vec![b'a'; 1_048_576];
    let mut bytes = accepted.clone();
    bytes.push(b'\n');
    bytes.extend_from_slice(&vec![b'b'; 1_048_577]);
    bytes.extend_from_slice(
        b"\n{\"type\":\"start-serve\",\"id\":\"next\"}\n{\"id\":\"unterminated\"}",
    );
    let mut input = BufReader::with_capacity(4093, Cursor::new(bytes));
    let output = Arc::new(Diagnostics::default());
    let reporter = Reporter::new(
        output.clone(),
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default(),
    );
    let (send, mut receive) = mpsc::channel(4);

    forward(&mut input, &send, &reporter);

    let first = receive.try_recv().unwrap();
    assert_eq!(first.len(), 1_048_576);
    assert!(
        first == accepted,
        "every byte of the line at the limit must be kept"
    );
    let next = receive.try_recv().unwrap();
    assert!(
        next == b"{\"type\":\"start-serve\",\"id\":\"next\"}",
        "expected the request after the skipped line, got {} bytes",
        next.len(),
    );
    assert_eq!(receive.try_recv(), Err(mpsc::error::TryRecvError::Empty));
    assert_eq!(
        *output.0.lock().unwrap(),
        ["! A request line was too long to read.\n"],
    );
}

#[test]
fn host_input_retries_an_interrupted_read() {
    let mut input = InterruptedOnce {
        interrupted: false,
        inner: Cursor::new(b"{\"type\":\"start-serve\",\"id\":\"a\"}\n".to_vec()),
    };
    let output = Arc::new(Diagnostics::default());
    let reporter = Reporter::new(
        output.clone(),
        Style {
            mode: Mode::Plain,
            color: false,
            ascii: false,
            columns: 80,
        },
        Redactor::default(),
    );
    let (send, mut receive) = mpsc::channel(4);

    forward(&mut input, &send, &reporter);

    assert_eq!(
        receive.try_recv(),
        Ok(b"{\"type\":\"start-serve\",\"id\":\"a\"}".to_vec()),
    );
    assert!(output.0.lock().unwrap().is_empty());
}

/// Fail the first read with `Interrupted`, as a signal can.
struct InterruptedOnce {
    interrupted: bool,
    inner: Cursor<Vec<u8>>,
}

impl Read for InterruptedOnce {
    fn read(&mut self, buffer: &mut [u8]) -> io::Result<usize> {
        self.inner.read(buffer)
    }
}

impl BufRead for InterruptedOnce {
    fn fill_buf(&mut self) -> io::Result<&[u8]> {
        if !self.interrupted {
            self.interrupted = true;
            return Err(io::ErrorKind::Interrupted.into());
        }
        self.inner.fill_buf()
    }

    fn consume(&mut self, amount: usize) {
        self.inner.consume(amount);
    }
}

#[derive(Default)]
struct Diagnostics(Mutex<Vec<String>>);

impl Output for Diagnostics {
    fn stdout(&self, text: &SafeText) {
        panic!("unexpected stdout: {text}");
    }

    fn stderr(&self, text: &SafeText) {
        self.0.lock().unwrap().push(text.to_string());
    }
}
