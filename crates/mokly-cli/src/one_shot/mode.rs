//! The terminal output mode and its progress line framing.

use std::env;
use std::sync::Arc;

use mokly_cli::output::{Mode, Style};
use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::terminal::{Screen, Terminal};

use super::redraw;

/// The output forms selected once at one-shot command entry.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum ProgressMode {
    Plain,
    Redraw,
    RichPipe,
    Spinner,
}

impl ProgressMode {
    pub(super) fn select(
        mode: Mode,
        tty: bool,
        setting: Option<&str>,
        debug_timings: bool,
    ) -> Self {
        if debug_timings {
            return Self::Plain;
        }
        match mode {
            Mode::Plain if setting == Some("redraw") => Self::Redraw,
            Mode::Plain => Self::Plain,
            Mode::Rich if tty => Self::Spinner,
            Mode::Rich => Self::RichPipe,
        }
    }

    pub(super) fn plain(self) -> bool {
        matches!(self, Self::Plain | Self::Redraw)
    }

    /// End a progress line: a redrawn frame returns to its start, and every
    /// other line ends with a line feed.
    pub(super) fn line(self, mut text: SafeText) -> SafeText {
        text.push_fixed(if self == Self::Redraw {
            fixed!("\r")
        } else {
            fixed!("\n")
        });
        text
    }

    /// Wrap the terminal writer for this mode. `columns` is the first width of
    /// stdout when stdout is a terminal.
    pub(super) fn terminal(
        self,
        inner: Arc<dyn Terminal>,
        columns: Option<usize>,
    ) -> Arc<dyn Terminal> {
        if self == Self::Redraw {
            redraw::terminal(inner, columns)
        } else {
            inner
        }
    }

    pub(super) fn interval(self) -> Option<u64> {
        match self {
            Self::Plain => Some(10_000),
            Self::Redraw => Some(3_000),
            Self::RichPipe | Self::Spinner => None,
        }
    }
}

/// Share the redraw line state with command errors.
pub(crate) fn command_output(
    style: &Style,
    debug_timings: bool,
    terminal: Arc<dyn Terminal>,
) -> (ProgressMode, Arc<dyn Terminal>) {
    let stdout = Screen::stdout();
    let rows = stdout == Screen::Rows;
    let setting = env::var("MOKLY_PROGRESS").ok();
    let mode = ProgressMode::select(
        style.mode,
        rows,
        setting.as_deref().filter(|_| stdout != Screen::FullLines),
        debug_timings,
    );
    (mode, mode.terminal(terminal, rows.then_some(style.columns)))
}
