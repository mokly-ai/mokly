//! Typed failures of base preparation and its IO boundaries.
//!
//! The text of each error is `Error::text` in `error/text.rs`: the crate tag
//! and Mokly's words as fixed parts, and the values as input parts.
//! `Display` writes the same text, so each sentence has one copy.

use std::io;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_git::error;
use thiserror::Error;

mod text;

/// Base preparation result.
pub type Result<T> = std::result::Result<T, Error>;

/// Recoverable preparation failures.
#[derive(Debug, Error)]
pub enum Error {
    /// A bounded source operation cannot classify this path.
    Limit {
        /// Requested source path or root.
        path: String,
        /// Typed budget failure.
        source: error::Error,
    },
    /// Original Git IO failure retained while the authoring layer emits its diagnostics.
    SourceFailure {
        /// Typed original adapter error.
        source: Arc<Error>,
    },
    /// Historical source validation failed at a named immutable base.
    Base {
        /// Pinned historical commit.
        commit: String,
        /// Dependencies came from a tier-two install with lifecycle scripts off.
        scripts_off: bool,
        /// Typed validation or preparation failure.
        source: Box<Error>,
    },
    /// Catalogue configuration or historical sources failed current validation.
    Catalogue {
        /// Original validation diagnostics.
        source: mokly_catalogue::error::CatalogueError,
    },
    /// A rendered document or resource failed validation.
    Graph {
        /// Original graph diagnostics.
        source: mokly_graph::error::GraphError,
    },
    /// The static output could not write or read a provisional view record.
    ViewOutput {
        /// The sink's original output error.
        source: Box<dyn std::error::Error + Send + Sync>,
    },
    /// The selected package manager executable could not be started.
    CommandUnavailable,
    /// A local package path leaves the repository source root.
    LocalOutside {
        /// Rejected authored specification.
        path: String,
    },
    /// A package-manager pipe exceeded its capture budget.
    CommandOutputLimit,
    /// Git source data could not be read.
    Git {
        /// Original typed Git failure.
        source: error::Error,
    },
    /// Preparation was cancelled by its generation owner.
    Cancelled,
    /// The cache cannot hold this entry alongside active leases.
    CacheLimit {
        /// Maximum retained bytes.
        limit: u64,
    },
    /// Cache path or metadata is unsafe.
    UnsafeCache {
        /// Rejected filesystem path.
        path: PathBuf,
    },
    /// Package-manager command is unavailable or failed.
    InstallFailed {
        /// Exit status, absent if the manager could not start.
        status: Option<i32>,
    },
    /// The dependency install reached its deadline.
    InstallTimeout,
    /// No supported manager or lockfile is available.
    UnsupportedManager,
    /// The available executable cannot use the requested manager dialect or pin.
    UnsupportedVersion,
    /// The sidecar has no Yarn Plug'n'Play resolver.
    YarnPnp,
    /// A requested dependency input was not a regular confined source.
    InvalidInput {
        /// Repository-relative input.
        path: String,
    },
    /// Adapter failure with a preserved source type.
    Internal(#[from] InternalError),
}

/// Internal adapter source errors.
#[derive(Debug, Error)]
pub enum InternalError {
    /// A before-view projection requires usage from an earlier view read.
    MissingViewUsage {
        /// Planned before view route.
        route: String,
    },
    /// The operating system could not supply a fresh publication identity.
    Entropy {
        /// Original random-source failure.
        source: getrandom::Error,
    },
    /// JSON decoding failed.
    Json {
        /// Original serialization failure.
        source: serde_json::Error,
    },
    /// Filesystem or process operation failed.
    Io {
        /// Original IO failure.
        source: io::Error,
    },
    /// Platform ownership failed.
    Platform {
        /// Original platform failure.
        source: mokly_platform::error::Error,
    },
    /// Worker thread failed to settle.
    Worker,
}

pub(crate) trait IoResult<T> {
    fn base(self) -> Result<T>;
}

impl<T> IoResult<T> for io::Result<T> {
    #[track_caller]
    fn base(self) -> Result<T> {
        match self {
            Ok(value) => Ok(value),
            Err(source) => Err(Error::Internal(InternalError::Io { source })),
        }
    }
}

pub(crate) trait GitResult<T> {
    fn base(self) -> Result<T>;
    fn at_path(self, path: &str) -> Result<T>;
}

impl<T> GitResult<T> for error::Result<T> {
    fn at_path(self, path: &str) -> Result<T> {
        match self {
            Err(error::Error::BlobLimit { path, limit }) => Err(Error::Limit {
                path,
                source: error::Error::ByteLimit { limit },
            }),
            Err(source) if source.is_limit() => Err(Error::Limit {
                path: path.into(),
                source,
            }),
            result => result.base(),
        }
    }
    #[track_caller]
    fn base(self) -> Result<T> {
        match self {
            Ok(value) => Ok(value),
            Err(error::Error::Cancelled) => Err(Error::Cancelled),
            Err(source) => Err(Error::Git { source }),
        }
    }
}

pub(crate) trait PlatformResult<T> {
    fn base(self) -> Result<T>;
}

impl<T> PlatformResult<T> for mokly_platform::error::Result<T> {
    #[track_caller]
    fn base(self) -> Result<T> {
        match self {
            Ok(value) => Ok(value),
            Err(source) => Err(InternalError::Platform { source }.into()),
        }
    }
}
