//! Serve reporter for plain terminal text and machine-readable state lines.

use std::process::ExitCode;
use std::sync::Arc;

use mokly_cli::output::Reporter;
use serde_json::json;

use crate::terminal::Terminal;

enum State<'a> {
    Listening { url: &'a str },
    Ready,
    Failed,
    Stopped,
}

/// Own Serve's output streams after reporter selection.
pub(super) struct ServeTerminal {
    terminal: Arc<dyn Terminal>,
    reporter: Reporter,
}

impl ServeTerminal {
    /// Route text and states through the same underlying terminal.
    pub(super) fn new(terminal: Arc<dyn Terminal>, reporter: Reporter) -> Self {
        Self { terminal, reporter }
    }

    /// Report that the loopback URL is listening and the catalogue is available.
    pub(super) fn ready(&self, url: &str) {
        self.state(State::Listening { url });
        self.state(State::Ready);
    }

    /// End the report with the state that corresponds to the process status.
    pub(super) fn finish(&self, status: ExitCode) -> ExitCode {
        self.state(if status == ExitCode::SUCCESS {
            State::Stopped
        } else {
            State::Failed
        });
        status
    }

    fn state(&self, state: State<'_>) {
        if self.reporter != Reporter::Json {
            return;
        }
        let line = match state {
            State::Listening { url } => json!({"state": "listening", "url": url}),
            State::Ready => json!({"state": "ready"}),
            State::Failed => json!({"state": "failed"}),
            State::Stopped => json!({"state": "stopped"}),
        };
        self.terminal.stdout(&format!("{line}\n"));
    }
}

impl Terminal for ServeTerminal {
    fn stdout(&self, text: &str) {
        match self.reporter {
            Reporter::Json => self.terminal.stderr(text),
            Reporter::Text(_) => self.terminal.stdout(text),
        }
    }

    fn stderr(&self, text: &str) {
        self.terminal.stderr(text);
    }

    fn raw_mode(&self, enabled: bool) {
        self.terminal.raw_mode(enabled);
    }
}
