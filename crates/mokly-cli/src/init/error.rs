//! Typed failures of setup discovery, checks, and writes.

use std::io;
use std::path::{Path, PathBuf};
use std::str::Utf8Error;

use mokly_catalogue::config::relative;
use thiserror::Error;

use super::paths::between;

/// An invalid package document or one of its setup sections.
#[derive(Debug, Error)]
pub enum ManifestError {
    /// The manifest is not UTF-8.
    #[error("package.json must be UTF-8 JSON: {0}")]
    Encoding(#[source] Utf8Error),
    /// The manifest is not JSON.
    #[error("package.json must be valid JSON: {0}")]
    Json(#[source] serde_json::Error),
    /// A setup section is not an object.
    #[error("{0} must be a JSON object")]
    Object(&'static str),
}

/// The reason a setup path cannot be used.
#[derive(Debug, Error)]
pub enum PathProblem {
    /// The operating system refused an operation.
    #[error("{0}")]
    Io(#[source] io::Error),
    /// The destination is not a regular file.
    #[error("expected a regular file or a missing path")]
    File,
    /// A path parent is not a directory.
    #[error("expected a directory")]
    Directory,
    /// A path escapes the project.
    #[error("a symbolic link or path leaves the project root")]
    Outside,
    /// Two paths have no relative representation.
    #[error("the path cannot be expressed relative to the current directory or package")]
    Relative,
    /// Two setup destinations overlap.
    #[error("the path overlaps another setup file: {0}")]
    Overlap(PathBuf),
    /// A destination changed after it was checked.
    #[error("the file changed during setup")]
    Changed,
}

/// A setup failure with its stable category and source path.
#[derive(Debug, Error)]
pub enum InitError {
    /// No manifest was found within the project.
    #[error("[mokly/init-package-missing] {path}: no package.json was found")]
    PackageMissing {
        /// The searched package path.
        path: PathBuf,
    },
    /// The manifest cannot supply setup inputs.
    #[error("[mokly/init-package-invalid] {path}: {source}")]
    PackageInvalid {
        /// The invalid package path.
        path: PathBuf,
        /// The package document failure.
        source: ManifestError,
    },
    /// A setup path cannot be checked or written.
    #[error("[mokly/init-path-conflict] {path}: {source}")]
    PathConflict {
        /// The affected setup path.
        path: PathBuf,
        /// The filesystem or path failure.
        source: PathProblem,
    },
}

impl InitError {
    /// Spell failure paths from the invocation, with an absolute POSIX fallback.
    pub(crate) fn for_output(mut self, cwd: &Path) -> Self {
        match &mut self {
            Self::PackageMissing { path } | Self::PackageInvalid { path, .. } => {
                *path = output_path(path, cwd);
            }
            Self::PathConflict { path, source } => {
                *path = output_path(path, cwd);
                if let PathProblem::Overlap(other) = source {
                    *other = output_path(other, cwd);
                }
            }
        }
        self
    }

    pub(super) fn path(path: &Path, source: PathProblem) -> Self {
        Self::PathConflict {
            path: path.into(),
            source,
        }
    }

    pub(crate) fn io(path: &Path, source: io::Error) -> Self {
        Self::path(path, PathProblem::Io(source))
    }
}

fn output_path(path: &Path, cwd: &Path) -> PathBuf {
    match between(path, cwd) {
        Ok(path) => path.into(),
        Err(_) => relative(path, Path::new("")).into(),
    }
}

#[cfg(test)]
#[path = "_tests_/error_tests.rs"]
mod error_tests;
