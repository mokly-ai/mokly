//! The public outcome of a file diff read, with display copies of the path and base branch.

use serde::Serialize;
use utoipa::ToSchema;

/// The runner's answer to a file diff read.
#[derive(Debug, Serialize, ToSchema)]
#[serde(tag = "result", rename_all = "kebab-case")]
pub enum AgentFileDiffView {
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
    FileTooLarge,
}
