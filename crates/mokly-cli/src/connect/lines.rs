//! Write Connect lines and errors with the current secret redactor.
//!
//! Each line is a [`Message`] of Mokly's fixed copy, the values that the
//! command computes, and input, such as the viewer URL or the error of the
//! operating system. The redactor turns it into [`SafeText`] once, so a short
//! code or link token hides only the input and never changes Mokly's words.
//! Each warning of the command is a case of [`ConnectWarning`].

use std::fmt::{self, Display};
use std::sync::Arc;
use std::time::Duration;

use mokly_link::wire::CliVersion;
use mokly_link::wire::exchange::LinkToken;
use mokly_link::wire::status::ServeSource;
use mokly_model::fixed;
use runner_agents::CLAUDE_VERSION;
use runner_core::OutputFilter;
use runner_core::protocol::sensitive::SensitiveString;

use crate::output::{Style, warning_line};
use crate::redaction::{Computed, Message, Redactor, SafeText};

use super::exchange::ExchangeFailure;
use super::own_warnings::ConnectWarning;

/// Output streams for the command. Each line is safe text, so its input has
/// passed the redactor.
pub trait Output: Send + Sync {
    /// Write a complete status line to standard output.
    fn stdout(&self, text: &SafeText);
    /// Write a complete diagnostic to standard error.
    fn stderr(&self, text: &SafeText);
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

    /// Write a warning of the command. Only its reason is redacted.
    pub(super) fn warning(&self, warning: ConnectWarning<'_>) {
        self.lines().warning(warning);
    }

    /// Write a tracing warning of the agent runner or of a Mokly library. Its
    /// whole text is one input part, because the command cannot tell the fixed
    /// words of a library from its values.
    pub(super) fn library_warning(&self, text: &str) {
        self.write_warning(&Message::new().input(text));
    }

    /// Write a warning with a mix of fixed words and redacted input.
    pub(crate) fn write_warning(&self, message: &Message) {
        self.output
            .stderr(&warning_line(&self.style, message, &self.redactor, false));
    }

    /// Warn that a child process could not be ended. The cause is input.
    pub(super) fn child_end_failed(&self, source: &dyn Display) {
        self.warning(ConnectWarning::ChildEndFailed(source));
    }

    /// Apply the reporter's redaction and control escaping to one reason.
    pub(super) fn redact_input(&self, reason: impl Display) -> SafeText {
        self.redactor.redact(&Message::new().input(reason))
    }

    /// Relay one stderr line of serve and return the same redacted text.
    pub(super) fn serve_stderr(&self, line: &str) -> SafeText {
        let mut text = self.redact_input(line);
        text.push_fixed(fixed!("\n"));
        self.output.stderr(&text);
        text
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
                reporter.warning(ConnectWarning::RunnerFilterPrepareFailed(&error));
                None
            }
        };
        Self {
            reporter,
            runner_filter,
        }
    }
}

/// Why the host ended the link.
pub(super) enum EndReason<'a> {
    /// The close reason that the host sent, which is input.
    Host(&'a str),
    /// The host did not accept the link token.
    TokenRejected,
}

/// Write the status lines, warnings, and refusals of one redactor.
#[derive(Clone, Copy)]
pub(super) struct Lines<'a> {
    pub(super) output: &'a dyn Output,
    pub(super) style: &'a Style,
    pub(super) redactor: &'a Redactor,
}

impl Lines<'_> {
    /// Write a warning of the command. Only its reason is redacted.
    pub(super) fn warning(&self, warning: ConnectWarning<'_>) {
        self.output.stderr(&warning.line(self.style, self.redactor));
    }

    pub(super) fn branch_invalid(&self) {
        self.status(Message::from(fixed!(
            "branch name not sent: it breaks the branch grammar"
        )));
    }

    /// Name the CLI that serves. Its version is input.
    pub(super) fn serve(&self, source: ServeSource, version: &CliVersion) {
        let source = match source {
            ServeSource::Checkout => fixed!("checkout"),
            ServeSource::Bundled => fixed!("bundled"),
        };
        self.status(
            Message::new()
                .fixed(fixed!("serve: "))
                .fixed(source)
                .fixed(fixed!(" "))
                .input(version.as_str()),
        );
    }

    /// Give the viewer URL, which is input.
    pub(super) fn linked(&self, url: &str) {
        self.status(Message::new().fixed(fixed!("linked: ")).input(url));
    }

    /// Say whether the agent runner offers Claude. The offered version is
    /// input. The version that Mokly needs is the computed [`ClaudeVersion`].
    pub(super) fn agent(&self, offered: Option<&str>) {
        self.status(match offered {
            Some(version) => Message::new()
                .fixed(fixed!("agent claude "))
                .input(version)
                .fixed(fixed!(": offered")),
            None => Message::new()
                .fixed(fixed!("agent claude: not offered, needs "))
                .computed(ClaudeVersion),
        });
    }

    /// End the link with the close reason of the host as input, or with the
    /// fixed cause of a link token that the host did not accept.
    pub(super) fn ended(&self, reason: EndReason<'_>) {
        let reason = match reason {
            EndReason::Host(reason) => Message::new().input(reason),
            EndReason::TokenRejected => Message::from(fixed!("token not accepted")),
        };
        self.status(Message::from(fixed!("ended by the host: ")).append(reason));
    }

    /// Give the wait in whole seconds, rounded up, as a computed number.
    pub(super) fn reconnecting(&self, wait: Duration) {
        let seconds = wait
            .as_secs()
            .saturating_add(u64::from(wait.subsec_nanos() > 0));
        self.status(
            Message::new()
                .fixed(fixed!("reconnecting in "))
                .computed(seconds)
                .fixed(fixed!(" s")),
        );
    }

    pub(super) fn refusal(&self, failure: ExchangeFailure) {
        self.output
            .stderr(&failure.diagnostic(self.style, self.redactor));
    }

    /// Write `Mokly connect ` and the message as one redacted status line.
    pub(super) fn status(&self, message: Message) {
        let mut line = self
            .redactor
            .redact(&Message::from(fixed!("Mokly connect ")).append(message));
        line.push_fixed(fixed!("\n"));
        self.output.stdout(&line);
    }
}

/// The Claude version that the agent runner needs: `CLAUDE_VERSION` of the
/// `runner-agents` crate, such as `2.1.318`.
#[derive(Clone, Copy, Debug)]
struct ClaudeVersion;

impl fmt::Display for ClaudeVersion {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(CLAUDE_VERSION)
    }
}

/// The text is `CLAUDE_VERSION`, a string literal of the `runner-agents`
/// crate at the Git revision that the workspace manifest pins. It is
/// compiled into the binary, so it holds no input.
impl Computed for ClaudeVersion {}

#[cfg(test)]
#[path = "_tests_/lines_tests.rs"]
mod lines_tests;
