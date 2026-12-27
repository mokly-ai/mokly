//! The one owner of raw mode, for the shortcuts of Serve and the code prompt of sign-in.

use std::io::{self, IsTerminal};
use std::sync::Arc;

use crossterm::terminal;

#[cfg(windows)]
use crate::console_input_mode::ConsoleInputMode;
use crate::terminal::Terminal;

/// Raw mode of the terminal at standard input, until the guard drops.
pub(super) struct RawMode(Restore);

impl RawMode {
    /// Turn on raw mode. The guard turns it off again only when this call turned it on.
    pub(super) fn enable(terminal: Arc<dyn Terminal>) -> io::Result<Self> {
        let previous = terminal::is_raw_mode_enabled().unwrap_or(false);
        #[cfg(windows)]
        let input_mode = ConsoleInputMode::read()?;
        if !previous {
            terminal::enable_raw_mode()?;
        }
        terminal.raw_mode(true);
        Ok(Self(Restore {
            raw_before: previous,
            #[cfg(windows)]
            input_mode,
            terminal,
        }))
    }

    /// A handle that restores the terminal while the holder of the guard is blocked.
    pub(super) fn restore(&self) -> Restore {
        self.0.clone()
    }
}

impl Drop for RawMode {
    fn drop(&mut self) {
        self.0.run();
    }
}

/// Gives the terminal back in the mode from before the guard. A second run changes nothing.
#[derive(Clone)]
pub(super) struct Restore {
    raw_before: bool,
    /// The mode from before the guard, because crossterm turns on the flags for echo, line
    /// input, and processed input on Windows, also when one of them was off.
    #[cfg(windows)]
    input_mode: ConsoleInputMode,
    terminal: Arc<dyn Terminal>,
}

impl Restore {
    pub(super) fn run(&self) {
        self.terminal.raw_mode(self.raw_before);
        if !self.raw_before && io::stdin().is_terminal() {
            #[cfg(windows)]
            let _ = self.input_mode.restore();
            #[cfg(not(windows))]
            let _ = terminal::disable_raw_mode();
        }
    }
}

#[cfg(all(test, windows))]
#[path = "_tests_/raw_mode_tests.rs"]
mod raw_mode_tests;
