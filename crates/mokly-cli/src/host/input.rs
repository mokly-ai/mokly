//! Read requests on a thread that can stay blocked when the runtime ends.

use std::io::{self, BufRead};
use std::sync::Arc;
use std::thread;

use tokio::sync::mpsc;

use crate::connect::lines::Reporter;
use mokly_model::fixed;

const REQUEST_BYTES: usize = 1024 * 1024;

/// Open a stream of input lines. Closing the stream requests shutdown.
pub trait InputSource: Send + Sync {
    /// Open the input and return the channel that receives its lines.
    fn open(&self) -> io::Result<mpsc::Receiver<Vec<u8>>>;
}

/// Read the program's standard input on a dedicated thread.
pub struct StandardInput {
    reporter: Arc<Reporter>,
}

impl StandardInput {
    /// Use the host's diagnostics queue for oversized requests.
    pub fn new(reporter: Arc<Reporter>) -> Self {
        Self { reporter }
    }
}

impl InputSource for StandardInput {
    fn open(&self) -> io::Result<mpsc::Receiver<Vec<u8>>> {
        let (send, receive) = mpsc::channel(16);
        let reporter = self.reporter.clone();
        thread::Builder::new()
            .name("mokly-host-stdin".into())
            .spawn(move || forward(&mut io::stdin().lock(), &send, &reporter))?;
        Ok(receive)
    }
}

fn forward(input: &mut dyn BufRead, send: &mpsc::Sender<Vec<u8>>, reporter: &Reporter) {
    while !send.is_closed() {
        match read_line(input) {
            Ok(Some(InputLine::Request(bytes))) => {
                if send.blocking_send(bytes).is_err() {
                    break;
                }
            }
            Ok(Some(InputLine::TooLong)) => {
                reporter.write_warning(&fixed!("A request line was too long to read.").into())
            }
            Ok(None) | Err(_) => break,
        }
    }
}

enum InputLine {
    Request(Vec<u8>),
    TooLong,
}

/// Read through one LF, retaining no more than the request limit before it.
fn read_line(input: &mut dyn BufRead) -> io::Result<Option<InputLine>> {
    let mut line = Vec::new();
    let mut too_long = false;
    loop {
        let available = match input.fill_buf() {
            Ok(available) => available,
            Err(error) if error.kind() == io::ErrorKind::Interrupted => continue,
            Err(error) => return Err(error),
        };
        if available.is_empty() {
            return Ok(None);
        }
        let newline = available.iter().position(|byte| *byte == b'\n');
        let count = newline.unwrap_or(available.len());
        if !too_long {
            let needed = line.len() + count;
            if needed > REQUEST_BYTES {
                too_long = true;
                line.clear();
            } else {
                if needed > line.capacity() {
                    let capacity = needed.max(line.capacity() * 2).min(REQUEST_BYTES);
                    line.reserve_exact(capacity - line.len());
                }
                line.extend_from_slice(&available[..count]);
            }
        }
        input.consume(count + usize::from(newline.is_some()));
        if newline.is_some() {
            return Ok(Some(if too_long {
                InputLine::TooLong
            } else {
                InputLine::Request(line)
            }));
        }
    }
}

#[cfg(test)]
#[path = "_tests_/input_tests.rs"]
mod input_tests;
