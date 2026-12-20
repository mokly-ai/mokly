//! The warnings that `mokly connect` writes itself.
//!
//! Each case of [`ConnectWarning`] is one line of the warning list of the
//! Connect protocol page and holds its reason. The case gives Mokly's fixed
//! words, the reason as input, and the retry delay as a computed number, so a
//! short code or link token hides only the reason. The warning writers of the
//! command take a case, not free text, so each new warning of the command gets
//! its case here. The warnings of the agent runner and of Mokly's libraries
//! come through [`WarningLayer`](super::warnings::WarningLayer) instead.

use std::fmt::Display;
use std::io;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;
use runner_core::Error;

use crate::output::{Style, warning_line};
use crate::redaction::{Message, Redactor, SafeText};

use super::runner::gh_wrapper::GhWrapperError;
use super::runner::mcp::McpFileError;

/// One warning that `mokly connect` writes itself, with its reason.
///
/// A reason from outside Mokly, such as the error of the operating system, is
/// input: the redactor hides each secret in it and escapes its control
/// characters. The fixed words and the seconds print unchanged.
pub enum ConnectWarning<'a> {
    /// Serve could not start.
    ServeStartFailed {
        /// The error of the operating system.
        reason: &'a dyn Display,
        /// The delay before serve starts again, in whole seconds.
        retry_in_seconds: u64,
    },
    /// A child process could not be ended. The reason is the error of the
    /// operating system.
    ChildEndFailed(&'a dyn Display),
    /// The stderr of serve could not be read.
    ServeOutputReadFailed(&'a io::Error),
    /// A stderr line of serve passed its limit, so the command does not show it.
    ServeLineTooLong,
    /// A report line of serve passed its limit, so the command does not read it.
    ReportLineTooLong,
    /// The machine ID file could not be used, so the run uses a temporary ID.
    MachineIdUnusable,
    /// The agent runner stopped before the command ended.
    RunnerStopped {
        /// The error of the runner, or `None` when the runner ended with no
        /// error. The line then gives the fixed cause `it exited`.
        error: Option<&'a Error>,
        /// The delay before the runner starts again, in whole seconds.
        retry_in_seconds: u64,
    },
    /// The local serve origin could not start.
    OriginStartFailed(&'a io::Error),
    /// The local serve origin could not accept a request. The origin tries
    /// again after 1 second, so the warning repeats while the cause lasts.
    OriginAcceptFailed(&'a io::Error),
    /// The Mokly MCP server could not be registered. The reason is a fixed
    /// cause or the error of the operating system.
    McpRegisterFailed(&'a McpFileError),
    /// The `gh` wrapper of the agent processes could not be prepared, so the
    /// runner starts without it. The reason is a fixed cause or the error of
    /// the operating system.
    GhHelperPrepareFailed(&'a GhWrapperError),
    /// The private files of the agent runner could not be prepared.
    RunnerFilesPrepareFailed(&'a io::Error),
    /// Git protection for the attachments folder could not be prepared.
    AttachmentIgnorePrepareFailed(&'a io::Error),
    /// The output filter of the agent runner could not be prepared. The
    /// reason is the error of the runner.
    RunnerFilterPrepareFailed(&'a Error),
    /// The private files of the agent runner could not be deleted at the end.
    RunnerFilesDeleteFailed(&'a io::Error),
}

impl ConnectWarning<'_> {
    /// Give the warning line of the terminal output contract, `! {message}` in
    /// plain mode. Only the reason passes the redactor as input.
    pub fn line(&self, style: &Style, redactor: &Redactor) -> SafeText {
        warning_line(style, &self.message(), redactor, false)
    }

    /// Give the fixed words, the reason, and the seconds of the warning.
    fn message(&self) -> Message {
        match self {
            Self::ServeStartFailed {
                reason,
                retry_in_seconds,
            } => retrying(
                fixed!("Serve could not start: "),
                input(reason),
                *retry_in_seconds,
            ),
            Self::ChildEndFailed(reason) => because(
                fixed!("A child process could not be ended: "),
                input(reason),
            ),
            Self::ServeOutputReadFailed(error) => {
                because(fixed!("Serve output could not be read: "), input(error))
            }
            Self::ServeLineTooLong => {
                Message::from(fixed!("A serve output line was too long to show."))
            }
            Self::ReportLineTooLong => {
                Message::from(fixed!("A serve report line was too long to read."))
            }
            Self::MachineIdUnusable => Message::from(fixed!(
                "Connect could not use the machine ID file. This run uses a temporary ID."
            )),
            Self::RunnerStopped {
                error,
                retry_in_seconds,
            } => {
                let reason = match error {
                    Some(error) => input(error),
                    None => Message::from(fixed!("it exited")),
                };
                retrying(
                    fixed!("The agent runner stopped: "),
                    reason,
                    *retry_in_seconds,
                )
            }
            Self::OriginStartFailed(error) => because(
                fixed!("Connect could not start the local serve origin: "),
                input(error),
            ),
            Self::OriginAcceptFailed(error) => because(
                fixed!("Connect could not accept a local serve request: "),
                input(error),
            ),
            Self::McpRegisterFailed(error) => because(
                fixed!("Connect could not register the Mokly MCP server: "),
                error.reason(),
            ),
            Self::GhHelperPrepareFailed(error) => because(
                fixed!("Connect could not prepare the gh helper: "),
                error.reason(),
            ),
            Self::RunnerFilesPrepareFailed(error) => because(
                fixed!("Connect could not prepare the agent runner files: "),
                input(error),
            ),
            Self::AttachmentIgnorePrepareFailed(error) => because(
                fixed!("Connect could not prepare .context/attachments/.gitignore: "),
                input(error),
            ),
            Self::RunnerFilterPrepareFailed(error) => because(
                fixed!("Connect could not prepare the agent runner filter: "),
                input(error),
            ),
            Self::RunnerFilesDeleteFailed(error) => because(
                fixed!("Connect could not delete the agent runner files: "),
                input(error),
            ),
        }
    }
}

/// Give a reason from outside Mokly as input.
fn input(reason: impl Display) -> Message {
    Message::new().input(reason)
}

/// Give the fixed words, the reason, and the closing full stop.
fn because(words: Fixed, reason: Message) -> Message {
    Message::new()
        .fixed(words)
        .append(reason)
        .fixed(fixed!("."))
}

/// Give the fixed words, the reason, and the delay before the next start.
fn retrying(words: Fixed, reason: Message, seconds: u64) -> Message {
    Message::new()
        .fixed(words)
        .append(reason)
        .fixed(fixed!(". Retrying in "))
        .computed(seconds)
        .fixed(fixed!(" s."))
}

#[cfg(test)]
#[path = "_tests_/own_warnings_tests.rs"]
mod own_warnings_tests;
