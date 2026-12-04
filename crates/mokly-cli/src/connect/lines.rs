//! Write Connect lines and errors with the current secret redactor.

use std::time::Duration;

use mokly_link::wire::CliVersion;
use mokly_link::wire::status::ServeSource;

use crate::output::Style;
use crate::redaction::Redactor;

use super::exchange::ExchangeFailure;

/// Output streams for the command.
pub trait Output: Send + Sync {
    /// Write a complete status line to standard output.
    fn stdout(&self, text: &str);
    /// Write a complete diagnostic to standard error.
    fn stderr(&self, text: &str);
}

#[derive(Clone, Copy)]
pub(super) struct Lines<'a> {
    pub(super) output: &'a dyn Output,
    pub(super) style: &'a Style,
    pub(super) redactor: &'a Redactor,
}

impl Lines<'_> {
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

    fn status(&self, message: &str) {
        let line = self.redactor.safe(&format!("Mokly connect {message}"));
        self.output.stdout(&format!("{line}\n"));
    }
}
