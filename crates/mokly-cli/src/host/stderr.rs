//! Bound pending diagnostics and summarize drops from the stderr writer.

use std::collections::VecDeque;
use std::io;
use std::mem;
use std::sync::Arc;

use crate::redaction::SafeText;
use mokly_model::fixed;

use super::writers::{Drain, Pending, Queue, spawn};

const STDERR_BYTES: usize = 1024 * 1024;

/// Send diagnostics to the host's dedicated stderr writer.
pub struct Stderr(Arc<Queue<WaitingText>>);

impl Stderr {
    /// Start the stderr writer with the supplied terminal sink.
    pub fn start(mut write: impl FnMut(&SafeText) + Send + 'static) -> io::Result<(Self, Drain)> {
        let (queue, drain) = spawn::<WaitingText>("mokly-host-stderr", move |unit| {
            if unit.dropped != 0 {
                write(&dropped_warning(unit.dropped));
            }
            if let Some(text) = unit.text {
                write(&text);
            }
            Ok(())
        })?;
        Ok((Self(queue), drain))
    }

    /// Queue diagnostic text or count its lines if it would exceed the budget.
    pub fn send(&self, text: &SafeText) {
        self.0.enqueue(|waiting| waiting.push(text));
    }
}

#[derive(Default)]
struct WaitingText {
    units: VecDeque<SafeText>,
    bytes: usize,
    dropped: usize,
}

struct Diagnostic {
    dropped: usize,
    text: Option<SafeText>,
}

impl WaitingText {
    fn push(&mut self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        if text.len() > STDERR_BYTES - self.bytes {
            let lines = text.bytes().filter(|byte| *byte == b'\n').count().max(1);
            self.dropped = self.dropped.saturating_add(lines);
        } else {
            self.bytes += text.len();
            self.units.push_back(text.clone());
        }
    }
}

#[cfg(test)]
#[path = "_tests_/stderr_tests.rs"]
mod stderr_tests;

impl Pending for WaitingText {
    type Unit = Diagnostic;

    fn take(&mut self) -> Option<Self::Unit> {
        let text = self.units.pop_front();
        if let Some(text) = &text {
            self.bytes -= text.len();
        }
        let dropped = mem::take(&mut self.dropped);
        if text.is_none() && dropped == 0 {
            None
        } else {
            Some(Diagnostic { dropped, text })
        }
    }
}

fn dropped_warning(count: usize) -> SafeText {
    let mut warning = SafeText::from(fixed!("! The host command dropped "));
    warning.push_computed(count);
    warning.push_fixed(if count == 1 {
        fixed!(" stderr line, because standard error was not read.\n")
    } else {
        fixed!(" stderr lines, because standard error was not read.\n")
    });
    warning
}
