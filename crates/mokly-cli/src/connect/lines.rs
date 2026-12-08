//! Write Connect lines and errors with the current secret redactor.

use std::fmt::Display;
use std::sync::Arc;
use std::time::Duration;

use mokly_link::wire::CliVersion;
use mokly_link::wire::exchange::LinkToken;
use mokly_link::wire::status::ServeSource;
use runner_core::OutputFilter;
use runner_core::protocol::sensitive::SensitiveString;

use crate::output::{Style, warning_line};
use crate::redaction::{Message, Redactor};

use super::exchange::ExchangeFailure;

/// Output streams for the command.
pub trait Output: Send + Sync {
    /// Write a complete status line to standard output.
    fn stdout(&self, text: &str);
    /// Write a complete diagnostic to standard error.
    fn stderr(&self, text: &str);
}

/// Own the terminal, style, and credentials shared by Serve and its probes.
pub struct Reporter {
    output: Arc<dyn Output>,
    style: Style,
    redactor: Redactor,
}

impl Reporter {
    /// Use the final redactor for diagnostics throughout the child lifetime.
    pub fn new(output: Arc<dyn Output>, style: Style, redactor: Redactor) -> Self {
        Self {
            output,
            style,
            redactor,
        }
    }

    pub(super) fn lines(&self) -> Lines<'_> {
        Lines {
            output: self.output.as_ref(),
            style: &self.style,
            redactor: &self.redactor,
        }
    }

    pub(super) fn warning(&self, message: &str) {
        self.lines().warning(message);
    }

    pub(super) fn child_end_failed(&self, source: &dyn Display) {
        self.warning(&format!("A child process could not be ended: {source}."));
    }

    pub(super) fn serve_stderr(&self, line: &str) {
        self.output
            .stderr(&format!("{}\n", self.redactor.safe(line)));
    }
}

/// Protect terminal output and saved runner data for the accepted link.
pub(super) struct LinkOutput {
    /// Reporter with both Connect credentials.
    pub(super) reporter: Arc<Reporter>,
    /// Filter the runner must use before it saves or sends data.
    pub(super) runner_filter: Option<Arc<OutputFilter>>,
}

impl LinkOutput {
    /// Share the accepted link token with both output paths before they start.
    pub(super) fn new(
        output: Arc<dyn Output>,
        style: Style,
        redactor: Redactor,
        link_token: &LinkToken,
    ) -> Self {
        let token = link_token.expose();
        let reporter = Arc::new(Reporter::new(
            output,
            style,
            redactor.with_secret(Some(token)),
        ));
        let filter = OutputFilter::default();
        let runner_filter = match filter.register_token(&SensitiveString::new(token)) {
            Ok(()) => Some(Arc::new(filter)),
            Err(error) => {
                reporter.warning(&format!(
                    "Connect could not prepare the agent runner filter: {error}."
                ));
                None
            }
        };
        Self {
            reporter,
            runner_filter,
        }
    }
}

#[derive(Clone, Copy)]
pub(super) struct Lines<'a> {
    pub(super) output: &'a dyn Output,
    pub(super) style: &'a Style,
    pub(super) redactor: &'a Redactor,
}

impl Lines<'_> {
    /// Write a warning whose whole text is input. Milestone 4 of the
    /// terminal message plan gives each warning its fixed parts.
    pub(super) fn warning(&self, message: &str) {
        self.output.stderr(&warning_line(
            self.style,
            &Message::new().input(message),
            self.redactor,
            false,
        ));
    }

    pub(super) fn branch_invalid(&self) {
        self.status("branch name not sent: it breaks the branch grammar");
    }

    pub(super) fn serve(&self, source: ServeSource, version: &CliVersion) {
        let source = match source {
            ServeSource::Checkout => "checkout",
            ServeSource::Bundled => "bundled",
        };
        self.status(&format!("serve: {source} {}", version.as_str()));
    }

    pub(super) fn linked(&self, url: &str) {
        self.status(&format!("linked: {url}"));
    }

    pub(super) fn ended(&self, reason: &str) {
        self.status(&format!("ended by the host: {reason}"));
    }

    pub(super) fn reconnecting(&self, wait: Duration) {
        let seconds = wait
            .as_secs()
            .saturating_add(u64::from(wait.subsec_nanos() > 0));
        self.status(&format!("reconnecting in {seconds} s"));
    }

    pub(super) fn refusal(&self, failure: ExchangeFailure) {
        self.output
            .stderr(&failure.diagnostic(self.style, self.redactor));
    }

    /// Write a redacted Connect status line.
    pub(super) fn status(&self, message: &str) {
        let line = self.redactor.safe(&format!("Mokly connect {message}"));
        self.output.stdout(&format!("{line}\n"));
    }
}
