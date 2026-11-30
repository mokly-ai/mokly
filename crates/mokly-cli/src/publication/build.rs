//! Static output and private directory boundaries for the publish command.

use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_model::output::upload::Publication;
use mokly_publish::runtime::Cancellation;
use mokly_publish::snapshot::OutputSnapshot;

use crate::publication::error::{DirectoryFailure, Error, Result};

/// Inputs pinned before static output generation.
#[derive(Clone, Debug)]
pub struct BuildRequest {
    /// Invocation directory for upward config discovery and relative --config.
    pub invocation_directory: PathBuf,
    /// Git repository root for metadata and confinement.
    pub repository_root: PathBuf,
    /// Private output directory outside the repository.
    pub directory: PathBuf,
    /// Explicit configuration, or normal upward discovery.
    pub config: Option<PathBuf>,
    /// Explicit base ref; the static builder otherwise uses review.base.
    pub base: Option<String>,
    /// Current-only output performs no base lookup.
    pub no_changes: bool,
    /// The user explicitly requested --strict.
    pub strict: bool,
    /// Inspected revision and repository metadata used for envelope finalization.
    pub publication: Publication,
}

/// Static output transaction composed from mokly-static at the CLI root.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = StaticOutputMock))]
pub trait StaticOutput: Send + Sync {
    /// Install the static output and return the prepared upload.
    /// See "Consistent Publication Snapshot" in `docs/protocol/mokly-publication.md`
    /// for which bytes the upload reads from installed output.
    fn build(
        &self,
        request: &BuildRequest,
        cancellation: &dyn Cancellation,
    ) -> Result<Arc<dyn OutputSnapshot>>;
}

/// Private build allocation and cleanup after a confirmed publication.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DirectoriesMock))]
pub trait Directories: Send + Sync {
    /// Create and return the exact private root outside the repository.
    fn create(&self, repository_root: &Path) -> Result<PathBuf>;
    /// Remove the stored private root as a unit without following symbolic links.
    /// Callers pass the path that `create` returned, never one rebuilt from output or
    /// environment data, so cleanup cannot remove another directory. Removing the whole
    /// root also removes the reservation beside the site.
    fn remove(&self, directory: &Path) -> Result<()>;
}

/// Host directory allocator. Failed publications retain their output for recovery.
pub struct SystemDirectories;

impl Directories for SystemDirectories {
    fn create(&self, repository_root: &Path) -> Result<PathBuf> {
        let requested: PathBuf = std::env::temp_dir().components().collect();
        let parent = match dunce::canonicalize(&requested) {
            Ok(parent) => parent,
            Err(source) => return Err(directory_error(requested, source)),
        };
        let repository_root = match dunce::canonicalize(repository_root) {
            Ok(root) => root,
            Err(source) => return Err(directory_error(parent, source)),
        };
        if parent.starts_with(&repository_root) {
            return Err(Error::Directory {
                temporary_root: parent,
                reason: DirectoryFailure::InsideRepository,
            });
        }
        let directory = match tempfile::Builder::new()
            .prefix("mokly-publish-")
            .tempdir_in(&parent)
        {
            Ok(directory) => directory,
            Err(source) => return Err(directory_error(parent, source)),
        };
        let real = match dunce::canonicalize(directory.path()) {
            Ok(directory) => directory,
            Err(source) => return Err(directory_error(parent, source)),
        };
        if real.starts_with(&repository_root) {
            return Err(Error::Directory {
                temporary_root: parent,
                reason: DirectoryFailure::InsideRepository,
            });
        }
        let _retained = directory.keep();
        Ok(real)
    }

    fn remove(&self, directory: &Path) -> Result<()> {
        if let Err(source) = std::fs::remove_dir_all(directory) {
            return Err(directory_error(directory.into(), source));
        }
        Ok(())
    }
}

fn directory_error(temporary_root: PathBuf, source: std::io::Error) -> Error {
    Error::Directory {
        temporary_root,
        reason: DirectoryFailure::Unavailable { source },
    }
}
