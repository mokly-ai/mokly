//! One injected terminal writer preserves line starts while raw input is active.
//!
//! The writer accepts only [`SafeText`], so every line reached the redactor
//! or holds only Mokly's fixed and computed text.
//!
//! A Windows console can print ANSI sequences as text, and can wrap a full row
//! before the carriage return that follows it. The writer turns both off for each
//! text that holds a sequence or a carriage return.

use std::io::{self, IsTerminal, Write};
use std::process;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_cli::redaction::SafeText;
use terminal_size::{Width, terminal_size_of};

#[cfg(windows)]
use crate::console_output_mode::{self, AnsiOutput};

#[cfg_attr(test, unimock::unimock(api = TerminalMock))]
pub(super) trait Terminal: Send + Sync {
    fn stdout(&self, text: &SafeText);
    /// A cache notice can wait for the terminal owner's startup handoff.
    fn cache_notice(&self, text: &SafeText) {
        self.stdout(text);
    }
    fn stderr(&self, text: &SafeText);
    fn raw_mode(&self, enabled: bool);
    /// The width that the terminal at stdout has now, or `None` when it gives none.
    fn columns(&self) -> Option<usize>;
}

#[derive(Default)]
pub(super) struct SystemTerminal {
    raw: AtomicBool,
}

impl Terminal for SystemTerminal {
    fn stdout(&self, text: &SafeText) {
        let mut stdout = io::stdout().lock();
        #[cfg(windows)]
        let _ansi = text
            .contains(['\x1b', '\r'])
            .then(|| AnsiOutput::enable(&stdout));
        let _ = stdout
            .write_all(lines(text, self.raw.load(Ordering::SeqCst)).as_bytes())
            .and_then(|()| stdout.flush());
    }
    fn stderr(&self, text: &SafeText) {
        let mut stderr = io::stderr().lock();
        #[cfg(windows)]
        let _ansi = text
            .contains(['\x1b', '\r'])
            .then(|| AnsiOutput::enable(&stderr));
        let _ = stderr.write_all(lines(text, self.raw.load(Ordering::SeqCst)).as_bytes());
    }
    fn raw_mode(&self, enabled: bool) {
        self.raw.store(enabled, Ordering::SeqCst);
    }
    fn columns(&self) -> Option<usize> {
        terminal_size_of(io::stdout())
            .map(|(Width(width), _)| usize::from(width))
            .filter(|width| *width > 0)
    }
}

/// What a standard stream of this process shows.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) enum Screen {
    /// The stream is not a terminal.
    None,
    /// A console that refuses ANSI sequences, so it shows only full lines.
    FullLines,
    /// A terminal that acts on ANSI sequences.
    Rows,
}

impl Screen {
    /// Ask stdout, once when a command starts.
    pub(super) fn stdout() -> Self {
        #[cfg(windows)]
        let refuses = console_output_mode::refuses(&io::stdout());
        #[cfg(not(windows))]
        let refuses = false;
        Self::of(io::stdout().is_terminal(), refuses)
    }

    /// Ask stderr, once when a command starts.
    pub(super) fn stderr() -> Self {
        #[cfg(windows)]
        let refuses = console_output_mode::refuses(&io::stderr());
        #[cfg(not(windows))]
        let refuses = false;
        Self::of(io::stderr().is_terminal(), refuses)
    }

    fn of(terminal: bool, refuses: bool) -> Self {
        match (terminal, refuses) {
            (false, _) => Self::None,
            (true, true) => Self::FullLines,
            (true, false) => Self::Rows,
        }
    }
}

/// End the process at once, with the console in the mode that Mokly found.
pub(super) fn exit(status: i32) -> ! {
    #[cfg(windows)]
    console_output_mode::close();
    process::exit(status)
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
