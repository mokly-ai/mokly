//! Typed errors shared by remote verification boundaries.

use std::io;
use std::num::ParseIntError;
use std::path::PathBuf;

use thiserror::Error;

use crate::remote::contracts::{Output, RequiredProgram};

/// Remote verification result.
pub type Result<T> = std::result::Result<T, Error>;

/// Named side-effecting operations for diagnostics.
#[derive(Clone, Copy, Debug)]
pub enum Operation {
    /// Read local Git state.
    Git,
    /// Authenticate or manage a Testbox.
    Blacksmith,
    /// Close the CLI's existing shared SSH connection.
    Ssh,
    /// Read or cancel a GitHub workflow run.
    Github,
    /// Compute the source fingerprint.
    Fingerprint,
    /// Validate downloaded reports.
    Aggregate,
    /// Open or write verification logs.
    Logs,
    /// Inspect an executable path.
    Program,
    /// Reserve or remove snapshot filesystem resources.
    Snapshot,
}

#[cfg(test)]
#[path = "_tests_/error_tests.rs"]
mod error_tests;

/// Failures that prevent a complete remote pass.
#[derive(Debug, Error)]
pub enum Error {
    /// Git did not return a full lowercase object identity.
    #[error("[xtask/remote] Git output must be one full 40-character lowercase hex SHA")]
    InvalidGitSha,
    /// The clock did not return the safe UTC run-name format.
    #[error("[xtask/remote] invalid UTC run identifier")]
    InvalidRunId,
    /// Runner preparation cannot create a snapshot without a pushed ancestor.
    #[error(
        "[xtask/remote] no origin ref shares history with HEAD; fetch origin or push the branch"
    )]
    NoBase,
    /// Captured snapshot files do not equal the live checkout source identity.
    #[error("[xtask/remote] snapshot fingerprint differs: expected {expected}; actual {actual}")]
    SnapshotFingerprint {
        /// Source identity read from the checkout.
        expected: String,
        /// Source identity read from the built snapshot.
        actual: String,
    },
    /// This run must never reuse or remove an already-existing path.
    #[error("[xtask/remote] snapshot path already exists: {}", path.display())]
    SnapshotExists {
        /// Run-specific path that another owner already created.
        path: PathBuf,
    },
    /// Git returned a count that cannot represent a nonnegative ahead distance.
    #[error("[xtask/remote] invalid Git ahead count: {source}")]
    AheadCount {
        /// Original count parse error.
        source: ParseIntError,
    },
    /// HOME did not supply the CLI's control directory location.
    #[error("[xtask/remote] HOME is unset or empty; cannot close shared SSH connection")]
    MissingHome,
    /// A child did not expose its configured output pipe.
    #[error("[xtask/remote] child output pipe is unavailable")]
    Pipe,
    /// A synchronized runtime resource failed.
    #[error("[xtask/remote] {operation:?} resource lock is poisoned")]
    Poisoned {
        /// Resource responsibility.
        operation: Operation,
    },
    /// Invalid effective executor value.
    #[error("[xtask/remote] invalid executor `{value}`; use auto, local or remote")]
    InvalidExecutor {
        /// Rejected mode value.
        value: String,
    },
    /// Remote requests cannot select a partial suite.
    #[error("[xtask/remote] remote execution requires the complete gate; remove --suite")]
    SelectedSuite,
    /// Hosted workflows must use the local gate.
    #[error("[xtask/remote] remote execution is unavailable in GitHub Actions")]
    GithubActions,
    /// One or more required executables are absent.
    #[error("[xtask/remote] missing executables: {}", missing_programs(programs))]
    MissingPrograms {
        /// Every missing program in required lookup order.
        programs: Vec<RequiredProgram>,
    },
    /// A system operation failed before returning an exit status.
    #[error("[xtask/remote] {operation:?} operation failed: {source}")]
    Io {
        /// Operation that failed.
        operation: Operation,
        /// Original system error.
        source: io::Error,
    },
    /// GitHub's field selector returned no run status.
    #[error("[xtask/remote] GitHub run state is empty")]
    EmptyGithubState,
    /// A command returned a failed or signal exit.
    #[error("[xtask/remote] {operation:?} command failed with {}{}", termination(*code), command_detail(detail))]
    Command {
        /// Command responsibility.
        operation: Operation,
        /// Numeric exit code, absent for a signal.
        code: Option<i32>,
        /// One bounded diagnostic line for cleanup commands only.
        detail: Option<String>,
    },
    /// Preserve both script streams alongside the original typed failure.
    #[error("[xtask/remote] {}", remote_message(source))]
    Captured {
        /// Original command or identity error.
        source: Box<Error>,
        /// Captured stdout, stderr and termination status.
        output: Output,
    },
    /// Warmup output must identify exactly one box.
    #[error("[xtask/remote] warmup reported {count} box IDs; expected exactly one")]
    WarmupIds {
        /// Number of canonical identifier lines.
        count: usize,
    },
    /// Separate warmups must not assign the same box to several commands.
    #[error("[xtask/remote] warmups repeated box ID {id}")]
    RepeatedBox {
        /// Repeated identifier.
        id: String,
    },
    /// Preparation cannot fall back when a box stop still failed.
    #[error(
        "[xtask/remote] preparation cleanup failed for {failures} boxes: {}",
        remote_message(source)
    )]
    PreparationCleanup {
        /// Original preparation error.
        source: Box<Error>,
        /// Boxes that remain neither stopped nor proven completed.
        failures: usize,
    },
    /// Probe lines or local fingerprint output are invalid.
    #[error("[xtask/remote] invalid or different {field} output; expected {expected}")]
    Identity {
        /// Identity field being checked.
        field: &'static str,
        /// Required identity value.
        expected: String,
    },
    /// A command of a caller's plan holds a value that a shell would need to
    /// quote, or a name that cannot name a log file.
    #[error(
        "[xtask/remote] invalid remote command value `{value}`; a name uses a-z, 0-9 and -, and a script or argument uses letters, digits and -_./,:="
    )]
    InvalidCommand {
        /// Rejected name, script, or argument.
        value: String,
    },
    /// The embedded CI shard file does not hold exactly a viewer and a browser total from 1 to 255.
    #[error("[xtask/remote] invalid scripts/verification/ci-shards.json: {0}")]
    ShardTotals(#[from] serde_json::Error),
    /// A worker panicked instead of producing a result.
    #[error("[xtask/remote] verification worker did not return a result")]
    Worker,
    /// An interrupt cancelled a step; only a final result adds the box count.
    #[error("[xtask/remote] an interrupt cancelled the operation")]
    Cancelled,
    /// The user interrupted the check; only a final result carries this count.
    #[error("[xtask/remote] verification interrupted; cleanup={cleanup} boxes remain")]
    Interrupted {
        /// Boxes that remain neither stopped nor proven completed.
        cleanup: usize,
    },
    /// Signal handling could not be installed.
    #[error("[xtask/remote] could not install interrupt handler: {source}")]
    Signal {
        /// Original signal installation error.
        source: ctrlc::Error,
    },
    /// At least one complete-gate requirement failed.
    #[error(
        "[xtask/remote] verification failed: {commands} commands, {reports} downloads, aggregate-failed={aggregate_failed}, changed-tree={}, cleanup={cleanup}",
        tree.changed()
    )]
    Verification {
        /// Failed suite commands.
        commands: usize,
        /// Failed report downloads.
        reports: usize,
        /// Aggregate failure.
        aggregate_failed: bool,
        /// Final source-tree comparison.
        tree: TreeCheck,
        /// Boxes that remain neither stopped nor proven completed; reported only.
        cleanup: usize,
    },
}

/// Final source-tree comparison after the suites.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum TreeCheck {
    /// The final fingerprint equals the starting fingerprint.
    Unchanged,
    /// The final fingerprint differs from the starting fingerprint.
    Changed,
    /// The final fingerprint read failed.
    Unreadable,
}

impl TreeCheck {
    /// Summary value for `unchanged-tree=`.
    pub(super) fn unchanged(self) -> &'static str {
        match self {
            Self::Unchanged => "true",
            Self::Changed => "false",
            Self::Unreadable => "unknown",
        }
    }

    /// Error value for `changed-tree=`.
    fn changed(self) -> &'static str {
        match self {
            Self::Unchanged => "false",
            Self::Changed => "true",
            Self::Unreadable => "unknown",
        }
    }
}

/// List each missing program beside its own installation guidance.
fn missing_programs(programs: &[RequiredProgram]) -> String {
    programs
        .iter()
        .map(|program| format!("`{}`; {}", program.name(), program.install_hint()))
        .collect::<Vec<_>>()
        .join(", ")
}

/// Keep this module's prefix once when an error wraps another remote error.
fn remote_message(error: &Error) -> String {
    let message = error.to_string();
    match message.strip_prefix("[xtask/remote] ") {
        Some(message) => message.to_owned(),
        None => message,
    }
}

/// Clear termination wording without Rust's Option debug notation.
fn termination(code: Option<i32>) -> String {
    match code {
        Some(code) => format!("exit {code}"),
        None => "a signal".to_owned(),
    }
}

/// Append a diagnostic only when the cleanup command supplied a line.
fn command_detail(detail: &Option<String>) -> String {
    match detail {
        Some(detail) => format!(": {detail}"),
        None => String::new(),
    }
}
