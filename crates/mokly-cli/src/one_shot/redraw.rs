//! Redraws and diagnostic writes share the same stdout line state.

use std::sync::{Arc, Mutex};

use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::progress_row;
use crate::terminal::Terminal;

/// Wrap `inner` for redraw mode. `columns` is the first width of stdout when
/// stdout is a terminal. Any other stdout gets each text unchanged.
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
    /// The width of the terminal when the open line was written.
    open: Mutex<Option<usize>>,
}

impl Terminal for Redraw {
    fn stdout(&self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        let mut open = self.open.lock().unwrap_or_else(|error| error.into_inner());
        *open = match self.columns {
            Some(columns) => progress_row::redraw(self.inner.as_ref(), columns, *open, text),
            None => {
                self.inner.stdout(text);
                text.ends_with('\r').then_some(usize::MAX)
            }
        };
    }

    fn stderr(&self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        let mut open = self.open.lock().unwrap_or_else(|error| error.into_inner());
        if let Some(before) = open.take() {
            match self.columns {
                Some(columns) => progress_row::close(self.inner.as_ref(), columns, before),
                None => self.inner.stdout(&SafeText::from(fixed!("\n"))),
            }
        }
        self.inner.stderr(text);
    }

    fn raw_mode(&self, enabled: bool) {
        self.inner.raw_mode(enabled);
    }

    fn columns(&self) -> Option<usize> {
        self.inner.columns()
    }
}
