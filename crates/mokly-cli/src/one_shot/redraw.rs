//! Redraws and diagnostic writes share the same stdout line state.

use std::sync::{Arc, Mutex};

use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::terminal::Terminal;

/// Wrap `inner` for redraw mode. `columns` is the width of stdout when stdout
/// is a terminal. Any other stdout gets each text unchanged.
pub(super) fn terminal(inner: Arc<dyn Terminal>, columns: Option<usize>) -> Arc<dyn Terminal> {
    Arc::new(Redraw {
        inner,
        columns,
        open: Mutex::default(),
    })
}

struct Redraw {
    inner: Arc<dyn Terminal>,
    columns: Option<usize>,
    open: Mutex<bool>,
}

impl Terminal for Redraw {
    fn stdout(&self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        let mut open = self.open.lock().unwrap_or_else(|error| error.into_inner());
        match self.columns {
            Some(columns) => self.inner.stdout(&row(text, *open, columns)),
            None => self.inner.stdout(text),
        }
        *open = text.ends_with('\r');
    }

    fn stderr(&self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        let mut open = self.open.lock().unwrap_or_else(|error| error.into_inner());
        if *open {
            self.inner.stdout(&SafeText::from(fixed!("\n")));
            *open = false;
        }
        self.inner.stderr(text);
    }

    fn raw_mode(&self, enabled: bool) {
        self.inner.raw_mode(enabled);
    }
}

/// Erase the open row that `text` replaces, and keep a new open line on one
/// row, because a carriage return moves back only to the start of a row.
fn row(text: &SafeText, open: bool, columns: usize) -> SafeText {
    let mut row = SafeText::default();
    if open {
        row.push_fixed(fixed!("\x1b[2K"));
    }
    match text.strip_suffix("\r") {
        Some(line) => {
            row.push(&line.bounded(columns));
            row.push_fixed(fixed!("\r"));
        }
        None => row.push(text),
    }
    row
}
