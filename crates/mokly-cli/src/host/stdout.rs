//! Order protocol lines and bound the bytes of waiting answers.

use std::collections::VecDeque;
use std::io::{self, Write};
use std::sync::Arc;

use super::writers::{Drain, Pending, Queue, spawn};

const ANSWER_BYTES: usize = 16 * 1024 * 1024;

/// How a serialized protocol line waits for stdout.
#[derive(Clone, Copy, Eq, PartialEq)]
pub enum Rule {
    /// Keep the line without charging the answer budget.
    Keep,
    /// Replace any waiting serve line and append the new one.
    Serve,
    /// Replace any waiting branch line and append the new one.
    Branch,
    /// Keep the line and count its bytes toward the answer budget.
    Answer,
}

/// Whether a queued line requests shutdown.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum Enqueued {
    /// Keep processing requests.
    Continue,
    /// The waiting answers passed the byte budget.
    AnswerBudgetExceeded,
}

/// Send serialized protocol lines to stdout.
pub trait ProtocolOutput: Send {
    /// Enqueue one complete line, including its line feed.
    fn send(&mut self, rule: Rule, line: Vec<u8>) -> Enqueued;
}

/// Start the host's stdout writer and flush each complete line.
pub fn queued_stdout(
    mut output: impl Write + Send + 'static,
) -> io::Result<(impl ProtocolOutput, Drain)> {
    let (queue, drain) = spawn::<WaitingLines>("mokly-host-stdout", move |line| {
        output.write_all(&line)?;
        output.flush()
    })?;
    Ok((Stdout(queue), drain))
}

struct Stdout(Arc<Queue<WaitingLines>>);

impl ProtocolOutput for Stdout {
    fn send(&mut self, rule: Rule, line: Vec<u8>) -> Enqueued {
        self.0
            .enqueue(|waiting| waiting.push(rule, line))
            .unwrap_or(Enqueued::Continue)
    }
}

#[derive(Default)]
struct WaitingLines {
    lines: VecDeque<(Rule, Box<[u8]>)>,
    answer_bytes: usize,
}

impl WaitingLines {
    fn push(&mut self, rule: Rule, line: Vec<u8>) -> Enqueued {
        match rule {
            Rule::Serve | Rule::Branch => {
                if let Some(index) = self.lines.iter().position(|(kind, _)| *kind == rule) {
                    self.lines.remove(index);
                }
            }
            Rule::Answer => self.answer_bytes += line.len(),
            Rule::Keep => {}
        }
        self.lines.push_back((rule, line.into_boxed_slice()));
        if self.answer_bytes > ANSWER_BYTES {
            Enqueued::AnswerBudgetExceeded
        } else {
            Enqueued::Continue
        }
    }
}

impl Pending for WaitingLines {
    type Unit = Box<[u8]>;

    fn take(&mut self) -> Option<Self::Unit> {
        let (rule, line) = self.lines.pop_front()?;
        if rule == Rule::Answer {
            self.answer_bytes -= line.len();
        }
        Some(line)
    }
}

#[cfg(test)]
#[path = "_tests_/stdout_tests.rs"]
mod stdout_tests;
