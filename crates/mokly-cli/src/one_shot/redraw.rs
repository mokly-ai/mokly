//! Redraws and diagnostic writes share the same stdout line state.

use std::sync::{Arc, Mutex};

use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::terminal::Terminal;

pub(super) fn terminal(inner: Arc<dyn Terminal>) -> Arc<dyn Terminal> {
    Arc::new(Redraw {
        inner,
        open: Mutex::default(),
    })
}

struct Redraw {
    inner: Arc<dyn Terminal>,
    open: Mutex<bool>,
}

impl Terminal for Redraw {
    fn stdout(&self, text: &SafeText) {
        if text.is_empty() {
            return;
        }
        let mut open = self.open.lock().unwrap_or_else(|error| error.into_inner());
        self.inner.stdout(text);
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
