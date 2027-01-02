//! Typed source IO failures shared by every adapter.

use std::io;
use std::path::{Path, PathBuf};

use thiserror::Error;
#[cfg(windows)]
use windows_sys::Win32::Foundation::{ERROR_CANT_RESOLVE_FILENAME, ERROR_STOPPED_ON_SYMLINK};

/// Source operation result.
pub type Result<T> = std::result::Result<T, SourceError>;

/// Source failures retain the operation, path, and original IO error.
#[derive(Debug, Error)]
pub enum SourceError {
    /// A historical checkout filter could not supply this resource.
    #[error("[mokly-source-interface/unavailable] {}: {message}", path.display())]
    Unavailable {
        /// Original resource path.
        path: PathBuf,
        /// Safe user diagnostic from the conversion boundary.
        message: String,
    },
    /// The caller explicitly cancelled source work.
    #[error("[mokly-source-interface/cancelled] source work cancelled: {}", path.display())]
    Cancelled {
        /// Source-tree path at the cancellation boundary.
        path: PathBuf,
    },
    /// A non-regular replacement or streamed bytes differ from the captured input.
    #[error("[mokly-source-interface/changed] input changed: {}", path.display())]
    Changed {
        /// Original source-tree path.
        path: PathBuf,
    },
    /// A file of the base copy no longer holds the bytes of the base commit.
    #[error("[mokly-source-interface/base-changed] base file changed: {}", path.display())]
    BaseChanged {
        /// Path of the file in the repository.
        path: PathBuf,
    },
    /// A source operation failed.
    #[error("[mokly-source-interface/io] {operation} {}: {source}", path.display())]
    Io {
        /// Stable operation name.
        operation: &'static str,
        /// Source-tree path, kept private from public JSON.
        path: PathBuf,
        /// Original error.
        source: io::Error,
    },
    /// An adapter failure that retains its original non-IO source type.
    #[error("[mokly-source-interface/internal] {0}")]
    Internal(#[from] InternalError),
}

/// Adapter failures that do not belong to the portable IO contract.
#[derive(Debug, Error)]
pub enum InternalError {
    /// A source-tree backend failed without an IO error conversion.
    #[error("{operation} {}: {source}", path.display())]
    Adapter {
        /// Source-tree operation.
        operation: &'static str,
        /// Private source-tree path.
        path: PathBuf,
        /// Original typed backend error, available through downcasting.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
}

impl SourceError {
    /// The error of the host for a path with a symbolic-link loop or with too many links.
    pub fn link_loop(operation: &'static str, path: &Path) -> Self {
        #[cfg(unix)]
        let source = io::Error::from_raw_os_error(libc::ELOOP);
        #[cfg(windows)]
        let source = io::Error::from_raw_os_error(ERROR_CANT_RESOLVE_FILENAME as i32);
        Self::Io {
            operation,
            path: path.into(),
            source,
        }
    }

    /// Whether path resolution stopped at a symbolic link or a symbolic-link loop.
    pub fn is_symlink_error(&self) -> bool {
        let Self::Io { source, .. } = self else {
            return false;
        };
        #[cfg(unix)]
        if source.raw_os_error() == Some(libc::ELOOP) {
            return true;
        }
        #[cfg(windows)]
        if source.raw_os_error().is_some_and(|code| {
            code == ERROR_CANT_RESOLVE_FILENAME as i32 || code == ERROR_STOPPED_ON_SYMLINK as i32
        }) {
            return true;
        }
        false
    }

    /// Whether a node vanished or became a non-directory during discovery.
    pub fn is_vanished(&self) -> bool {
        let Self::Io { source, .. } = self else {
            return false;
        };
        matches!(
            source.kind(),
            io::ErrorKind::NotFound | io::ErrorKind::NotADirectory
        )
    }

    /// Portable error code for the configuration diagnostic.
    pub fn code(&self) -> &'static str {
        let Self::Io { source, .. } = self else {
            return "unknown";
        };
        #[cfg(unix)]
        match source.raw_os_error() {
            Some(libc::ELOOP) => return "ELOOP",
            Some(libc::ENAMETOOLONG) => return "ENAMETOOLONG",
            _ => {}
        }
        match source.kind() {
            io::ErrorKind::NotFound => "ENOENT",
            io::ErrorKind::NotADirectory => "ENOTDIR",
            io::ErrorKind::PermissionDenied => "EACCES",
            io::ErrorKind::InvalidInput => "EINVAL",
            _ => "unknown",
        }
    }
}

#[cfg(test)]
#[path = "_tests_/error_tests.rs"]
mod error_tests;
