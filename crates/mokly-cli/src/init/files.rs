//! File checks and whole-file installation for setup.

use std::fs::{self, Metadata};
use std::io::{self, Write};
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use tempfile::Builder;

use super::error::{InitError, PathProblem};

/// The requested file and its checked destination, which may follow a link.
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Target {
    pub(super) path: PathBuf,
    pub(super) destination: PathBuf,
    pub(super) exists: bool,
}

/// The file operations needed by the setup plan.
#[cfg_attr(test, unimock::unimock(api = FilesMock))]
pub(crate) trait Files: Send + Sync {
    /// Resolve the identity of an existing path.
    fn canonicalize(&self, path: &Path) -> Result<PathBuf, InitError>;
    /// Find the closest directory in the requested path or its parents.
    fn nearest_directory(&self, path: &Path) -> Result<PathBuf, InitError>;
    /// Check a path under the project root without creating anything.
    fn check(&self, root: &Path, path: &Path) -> Result<Target, InitError>;
    /// Whether a lockfile is present.
    fn is_file(&self, path: &Path) -> bool;
    /// Read checked bytes, or bytes from the packaged skill.
    fn read(&self, path: &Path) -> Result<Vec<u8>, InitError>;
    /// Install bytes whole. Fail if another writer changed the checked file.
    fn replace(
        &self,
        root: &Path,
        file: &Target,
        before: Option<&[u8]>,
        after: &[u8],
    ) -> Result<bool, InitError>;
}

pub(crate) struct SystemFiles;

impl Files for SystemFiles {
    fn canonicalize(&self, path: &Path) -> Result<PathBuf, InitError> {
        io_at(path, dunce::canonicalize(path))
    }

    fn nearest_directory(&self, path: &Path) -> Result<PathBuf, InitError> {
        for candidate in path.ancestors() {
            let Some(_) = metadata(candidate)? else {
                continue;
            };
            let actual = self.canonicalize(candidate)?;
            if !actual.is_dir() {
                return Err(InitError::path(candidate, PathProblem::Directory));
            }
            return Ok(candidate.into());
        }
        Err(InitError::path(path, PathProblem::Directory))
    }

    fn check(&self, root: &Path, path: &Path) -> Result<Target, InitError> {
        let Ok(relative) = path.strip_prefix(root) else {
            return Err(InitError::path(path, PathProblem::Outside));
        };
        let canonical_root = canonical_root(root, self)?;
        let mut destination = canonical_root.clone();
        let mut remaining = relative.components().peekable();
        while let Some(part) = remaining.next() {
            destination.push(part.as_os_str());
            let Some(node) = metadata(&destination)? else {
                destination.extend(remaining.map(|part| part.as_os_str()));
                return Ok(target(path, destination, false));
            };
            if node.is_symlink() {
                destination = self.canonicalize(&destination)?;
                if !destination.starts_with(&canonical_root) {
                    return Err(InitError::path(path, PathProblem::Outside));
                }
            }
            if remaining.peek().is_none() {
                if destination.is_file() {
                    return Ok(target(path, destination, true));
                }
                return Err(InitError::path(path, PathProblem::File));
            }
            if !destination.is_dir() {
                return Err(InitError::path(path, PathProblem::Directory));
            }
        }
        Err(InitError::path(path, PathProblem::File))
    }

    fn is_file(&self, path: &Path) -> bool {
        path.is_file()
    }

    fn read(&self, path: &Path) -> Result<Vec<u8>, InitError> {
        io_at(path, fs::read(path))
    }

    fn replace(
        &self,
        root: &Path,
        file: &Target,
        before: Option<&[u8]>,
        after: &[u8],
    ) -> Result<bool, InitError> {
        let current = self.check(root, &file.path)?;
        if current.destination != file.destination {
            return Err(InitError::path(&file.path, PathProblem::Changed));
        }
        if current.exists {
            let bytes = self.read(&current.destination)?;
            if bytes == after {
                return Ok(false);
            }
            if Some(bytes.as_slice()) != before {
                return Err(InitError::path(&file.path, PathProblem::Changed));
            }
        } else if before.is_some() {
            return Err(InitError::path(&file.path, PathProblem::Changed));
        }
        io_at(&file.path, install(&current, after))?;
        Ok(true)
    }
}

fn target(path: &Path, destination: PathBuf, exists: bool) -> Target {
    Target {
        path: path.into(),
        destination,
        exists,
    }
}

fn canonical_root(root: &Path, files: &dyn Files) -> Result<PathBuf, InitError> {
    let existing = files.nearest_directory(root)?;
    let mut destination = files.canonicalize(&existing)?;
    if let Ok(missing) = root.strip_prefix(&existing)
        && !missing.as_os_str().is_empty()
    {
        destination.push(missing);
    }
    Ok(destination)
}

fn metadata(path: &Path) -> Result<Option<Metadata>, InitError> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(source) => Err(InitError::io(path, source)),
    }
}

fn install(file: &Target, bytes: &[u8]) -> io::Result<()> {
    let parent = file
        .destination
        .parent()
        .ok_or(io::ErrorKind::InvalidInput)?;
    fs::create_dir_all(parent)?;
    #[cfg(unix)]
    let mut temporary = Builder::new()
        .permissions(fs::Permissions::from_mode(if file.exists {
            0o600
        } else {
            0o666
        }))
        .tempfile_in(parent)?;
    #[cfg(not(unix))]
    let mut temporary = Builder::new().tempfile_in(parent)?;
    temporary.write_all(bytes)?;
    let installed = if file.exists {
        temporary
            .as_file()
            .set_permissions(fs::metadata(&file.destination)?.permissions())?;
        temporary.persist(&file.destination)
    } else {
        temporary.persist_noclobber(&file.destination)
    };
    match installed {
        Ok(_) => Ok(()),
        Err(error) => Err(error.error),
    }
}

fn io_at<T>(path: &Path, result: io::Result<T>) -> Result<T, InitError> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(InitError::io(path, source)),
    }
}
