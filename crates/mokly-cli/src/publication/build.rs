//! Static output and private directory boundaries for the publish command.

use std::env;
use std::ffi::OsStr;
use std::fs;
use std::io;
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_model::output::upload::Publication;
use mokly_publish::runtime::Cancellation;
use mokly_publish::snapshot::Prepared;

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
    ) -> Result<Arc<Prepared>>;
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

/// Host directory allocator. On Linux, tries `/var/tmp` first when `TMPDIR` is unset or empty.
/// Failed publications retain their output for recovery.
pub struct SystemDirectories;

impl Directories for SystemDirectories {
    fn create(&self, repository_root: &Path) -> Result<PathBuf> {
        let (tmpdir, linux_roots) = if cfg!(target_os = "linux") {
            (
                env::var_os("TMPDIR"),
                Some([Path::new("/var/tmp"), Path::new("/tmp")]),
            )
        } else {
            (None, None)
        };
        let system_root = env::temp_dir();
        let roots = temporary_roots(tmpdir.as_deref(), linux_roots, &system_root);
        create_in_roots(roots, &mut |root| create_in_root(root, repository_root))
    }

    fn remove(&self, directory: &Path) -> Result<()> {
        if let Err(source) = fs::remove_dir_all(directory) {
            return Err(directory_error(directory.into(), source));
        }
        Ok(())
    }
}

fn temporary_roots<'a>(
    tmpdir: Option<&OsStr>,
    linux_roots: Option<[&'a Path; 2]>,
    system_root: &'a Path,
) -> (Option<&'a Path>, &'a Path) {
    if let Some([preferred, fallback]) = linux_roots
        && tmpdir.is_none_or(OsStr::is_empty)
    {
        return (Some(preferred), fallback);
    }
    (None, system_root)
}

fn create_in_roots(
    (preferred, final_root): (Option<&Path>, &Path),
    attempt: &mut dyn FnMut(&Path) -> Result<PathBuf>,
) -> Result<PathBuf> {
    if let Some(root) = preferred
        && let Ok(directory) = attempt(root)
    {
        return Ok(directory);
    }
    attempt(final_root)
}

fn create_in_root(root: &Path, repository_root: &Path) -> Result<PathBuf> {
    let requested: PathBuf = root.components().collect();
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
    let mut builder = tempfile::Builder::new();
    builder.prefix("mokly-publish-");
    #[cfg(unix)]
    builder.permissions(fs::Permissions::from_mode(0o700));
    let directory = match builder.tempdir_in(&parent) {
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

fn directory_error(temporary_root: PathBuf, source: io::Error) -> Error {
    Error::Directory {
        temporary_root,
        reason: DirectoryFailure::Unavailable { source },
    }
}

#[cfg(test)]
#[path = "_tests_/build_tests.rs"]
mod build_tests;
