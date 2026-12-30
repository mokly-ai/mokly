//! Serve reporter for plain terminal text and machine-readable state lines.

use std::process::ExitCode;
use std::sync::Arc;

use mokly_cli::computed_values::ServeUrl;
use mokly_cli::output::Reporter;
use mokly_cli::redaction::SafeText;
use mokly_model::fixed;

use crate::terminal::Terminal;

enum State {
    Listening { url: ServeUrl },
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
    pub(super) fn ready(&self, url: ServeUrl) {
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

    /// Write one compact JSON state line. Its keys and state names are fixed,
    /// and the URL is computed, so no character of it needs a JSON escape.
    fn state(&self, state: State) {
        if self.reporter != Reporter::Json {
            return;
        }
        let mut line = match state {
            State::Listening { url } => {
                let mut line = SafeText::from(fixed!("{\"state\":\"listening\",\"url\":\""));
                line.push_computed(url);
                line.push_fixed(fixed!("\"}"));
                line
            }
            State::Ready => SafeText::from(fixed!("{\"state\":\"ready\"}")),
            State::Failed => SafeText::from(fixed!("{\"state\":\"failed\"}")),
            State::Stopped => SafeText::from(fixed!("{\"state\":\"stopped\"}")),
        };
        line.push_fixed(fixed!("\n"));
        self.terminal.stdout(&line);
    }
}

impl Terminal for ServeTerminal {
    fn stdout(&self, text: &SafeText) {
        match self.reporter {
            Reporter::Json => self.terminal.stderr(text),
            Reporter::Text(_) => self.terminal.stdout(text),
        }
    }

    fn stderr(&self, text: &SafeText) {
        self.terminal.stderr(text);
    }

    fn raw_mode(&self, enabled: bool) {
        self.terminal.raw_mode(enabled);
    }

    fn columns(&self) -> Option<usize> {
        self.terminal.columns()
    }
}
