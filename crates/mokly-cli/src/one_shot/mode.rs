//! The terminal output mode and its progress line framing.

use std::env;
use std::io::{self, IsTerminal};
use std::sync::Arc;

use mokly_cli::output::{Mode, Style};

use crate::terminal::Terminal;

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

    pub(super) fn line(self, text: &str) -> String {
        let end = if self == Self::Redraw { '\r' } else { '\n' };
        format!("{text}{end}")
    }

    pub(super) fn terminal(self, inner: Arc<dyn Terminal>) -> Arc<dyn Terminal> {
        if self == Self::Redraw {
            redraw::terminal(inner)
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
    let mode = ProgressMode::select(
        style.mode,
        io::stdout().is_terminal(),
        env::var("MOKLY_PROGRESS").ok().as_deref(),
        debug_timings,
    );
    (mode, mode.terminal(terminal))
}
