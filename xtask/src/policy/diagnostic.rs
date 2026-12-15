//! Typed, actionable file validation failures. The private task runner reports
//! its policy violations with the same type.

use std::path::PathBuf;

use thiserror::Error;

/// A specific repository contract violation.
#[derive(Debug, Error, PartialEq, Eq)]
pub enum Violation {
    /// MIT source depends on cloud source through a manifest or an import.
    #[error("[xtask/boundary] {path}: depends on AGPL source {dependency}")]
    CloudDependency {
        /// Manifest or source file that holds the dependency.
        path: PathBuf,
        /// Cloud crate or package that it depends on.
        dependency: String,
    },
    /// The GitHub App server page has no single valid subscription sentence.
    #[error(
        "[xtask/diagnostic] invalid GitHub subscription list in docs/protocol/cloud/github-app-server.md"
    )]
    GitHubSubscriptions,
    /// A subscribed GitHub event has no recorded delivery file.
    #[error("[xtask/diagnostic] missing GitHub delivery fixture for subscribed event: {0}")]
    GitHubDeliveryFixture(String),
    /// An API error reason, its catalogue row, or a mention of it is invalid.
    #[error("[xtask/diagnostic] invalid OpenAPI reason: {0}")]
    OpenapiReason(String),
    /// An implemented operation declares a reserved or deferred reason.
    #[error(
        "[xtask/diagnostic] implemented OpenAPI operation {operation} declares reserved reason {reason}"
    )]
    OpenapiReservedReason {
        /// Operation identifier.
        operation: String,
        /// Reserved or deferred reason.
        reason: String,
    },
    /// A line of a Git-visible text file ends with a space or a tab.
    #[error("[xtask/diagnostic] {path}:{line}: trailing whitespace")]
    TrailingWhitespace {
        /// Text file.
        path: PathBuf,
        /// One-based line number.
        line: usize,
    },
    /// A Git-visible text file does not end with a newline.
    #[error("[xtask/diagnostic] {0}: missing final newline")]
    FinalNewline(PathBuf),
    /// A Git-visible text file ends with a blank line.
    #[error("[xtask/diagnostic] {0}: blank line at end of file")]
    FinalBlankLine(PathBuf),
    /// A pin table, pin file, or template has no single value for a pin.
    #[error("[xtask/diagnostic] {0}: missing toolchain version row")]
    MissingPin(String),
    /// A pin file or an installed tool differs from its pin.
    #[error("[xtask/diagnostic] {path}: {field} must be {expected}, found {actual}")]
    PinMismatch {
        /// Pin file or tool.
        path: PathBuf,
        /// Field or version that differs.
        field: String,
        /// Pinned value.
        expected: String,
        /// Value found.
        actual: String,
    },
    /// A migration lock line is not a checksum and a migration path.
    #[error("[xtask/diagnostic] migration lock line {0}: invalid entry")]
    InvalidLock(usize),
    /// Migration lock entries repeat or are out of order.
    #[error("[xtask/diagnostic] migration lock entries must be unique and sorted")]
    LockOrder,
    /// A locked migration file differs from its checksum or is missing.
    #[error("[xtask/diagnostic] {0}: locked migration was changed or removed")]
    ChangedMigration(PathBuf),
    /// A migration SQL file has no lock entry.
    #[error("[xtask/diagnostic] {0}: migration SQL file has no lock entry")]
    UnlockedMigration(PathBuf),
    /// A migration directory or SQL pair breaks the layout rule.
    #[error("[xtask/diagnostic] {0}: invalid migration directory or SQL pair")]
    MigrationLayout(PathBuf),
    /// A migration lock entry of `origin/main` changed or was inserted before it.
    #[error("[xtask/diagnostic] {0}: migration lock differs from origin/main")]
    ChangedBaseline(PathBuf),
    /// A committed generated API artifact differs from the generator output.
    #[error(
        "[xtask/diagnostic] {path}:{line}: generated API artifact drift: expected {expected}, found {actual}"
    )]
    GeneratedDrift {
        /// Generated file.
        path: PathBuf,
        /// One-based line of the first difference.
        line: usize,
        /// Generated line.
        expected: String,
        /// Committed line.
        actual: String,
    },
}
