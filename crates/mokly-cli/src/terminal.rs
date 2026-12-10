//! One injected terminal writer preserves line starts while raw input is active.
//!
//! The writer accepts only [`SafeText`], so every line reached the redactor
//! or holds only Mokly's fixed and computed text.

use std::io::{self, Write};
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_cli::redaction::SafeText;

#[cfg_attr(test, unimock::unimock(api = TerminalMock))]
pub(super) trait Terminal: Send + Sync {
    fn stdout(&self, text: &SafeText);
    /// A cache notice can wait for the terminal owner's startup handoff.
    fn cache_notice(&self, text: &SafeText) {
        self.stdout(text);
    }
    fn stderr(&self, text: &SafeText);
    fn raw_mode(&self, enabled: bool);
}

#[derive(Default)]
pub(super) struct SystemTerminal {
    raw: AtomicBool,
}

impl Terminal for SystemTerminal {
    fn stdout(&self, text: &SafeText) {
        let mut stdout = io::stdout().lock();
        let _ = stdout
            .write_all(lines(text, self.raw.load(Ordering::SeqCst)).as_bytes())
            .and_then(|()| stdout.flush());
    }
    fn stderr(&self, text: &SafeText) {
        let _ = io::stderr()
            .lock()
            .write_all(lines(text, self.raw.load(Ordering::SeqCst)).as_bytes());
    }
    fn raw_mode(&self, enabled: bool) {
        self.raw.store(enabled, Ordering::SeqCst);
    }
}

fn lines(text: &str, raw: bool) -> String {
    if raw {
        text.replace("\r\n", "\n").replace('\n', "\r\n")
    } else {
        text.into()
    }
}

#[cfg(test)]
#[path = "_tests_/terminal_tests.rs"]
mod terminal_tests;
