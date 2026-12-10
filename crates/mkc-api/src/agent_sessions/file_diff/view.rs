//! Public file diff outcomes with display copies of the path and base branch.

use runner_protocol::files::reads::{FileDiffOutcome, FileError};
use serde::Serialize;
use utoipa::ToSchema;

use crate::agent_turns::projection::display::display_value;

/// The runner's answer to a file diff read.
#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "result", rename_all = "kebab-case")]
pub(crate) enum AgentFileDiffView {
    /// The patch against the current base of the branch.
    Diff {
        /// Display path relative to the file root.
        path: String,
        /// Display name of the base branch, if present.
        #[serde(rename = "baseBranch")]
        #[schema(required)]
        base_branch: Option<String>,
        /// Unified patch for the file.
        patch: String,
        /// Whether the file is binary.
        binary: bool,
    },
    /// The runner could not find the file.
    FileNotFound,
    /// The runner could not read the file or its diff.
    FileUnavailable,
    /// The file diff exceeded the runner's byte limit.
    FileTooLarge {
        /// Size of the data in bytes.
        #[serde(rename = "sizeBytes")]
        #[schema(minimum = 0)]
        size_bytes: u64,
        /// The byte limit that applied to the read.
        #[serde(rename = "limitBytes")]
        #[schema(minimum = 0)]
        limit_bytes: u64,
    },
}

impl From<FileDiffOutcome> for AgentFileDiffView {
    fn from(outcome: FileDiffOutcome) -> Self {
        match outcome {
            FileDiffOutcome::Success { diff, .. } => Self::Diff {
                path: display_value(diff.path, diff.display_path),
                base_branch: diff
                    .base_branch
                    .map(|real| display_value(real, diff.display_base_branch)),
                patch: diff.patch,
                binary: diff.binary,
            },
            FileDiffOutcome::Failure { error, .. } => match error {
                FileError::NotFound { .. } => Self::FileNotFound,
                FileError::Unavailable { .. } => Self::FileUnavailable,
                FileError::TooLarge {
                    size_bytes,
                    limit_bytes,
                    ..
                } => Self::FileTooLarge {
                    size_bytes: size_bytes.get(),
                    limit_bytes: limit_bytes.get(),
                },
            },
        }
    }
}
