//! Confined working reads and incremental immutable-source extraction.

use std::collections::BTreeSet;
use std::fs;
use std::io::{self, ErrorKind, Read};
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::{Path, PathBuf};

use mokly_platform::links;

use crate::error::{Error, InternalError, IoResult, Result};
use crate::fingerprint::{self, Fingerprint};
use crate::identity::RepoPath;

/// An owned fresh extraction, removed on failure until `finish` succeeds.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = ArchiveMock))]
pub trait Archive: Send + Sync {
    /// Move a finished file of the same volume to its new path. A path that the host
    /// cannot store is skipped, and an existing file is refused. The archive has no other
    /// writer, so the check and the move need no exclusive rename, which some volumes lack.
    fn place(&mut self, path: &RepoPath, file: &Path, executable: bool) -> Result<()>;
    /// Keep the complete extraction.
    fn finish(&mut self) -> Result<()>;
}

/// Filesystem boundary for checkout identity and source access.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DiskMock))]
pub trait Disk: Send + Sync {
    /// Resolve an existing directory's identity.
    fn canonicalize(&self, path: &Path) -> Result<PathBuf>;
    /// Locate the entry and possible checkout boundary that Git can inspect.
    fn working_path(&self, root: &Path, path: &RepoPath) -> Result<WorkingPath>;
    /// List the names that a folder stores; a folder that cannot be listed gives none.
    fn names(&self, folder: &Path) -> BTreeSet<String>;
    /// Read a confined regular working file; a vanished candidate returns none.
    fn read(&self, root: &Path, path: &RepoPath, limit: usize) -> Result<Option<Vec<u8>>>;
    /// Fingerprint a confined regular file; a vanished file returns none.
    fn fingerprint(&self, root: &Path, path: &RepoPath) -> Result<Option<Fingerprint>>;
    /// Read a confined regular file that still matches `expected`; a changed
    /// or vanished file returns none.
    fn read_pinned(
        &self,
        root: &Path,
        path: &RepoPath,
        limit: usize,
        expected: &Fingerprint,
    ) -> Result<Option<Vec<u8>>>;
    /// Hash a confined regular file that still matches `expected` with SHA-256,
    /// without retaining it; a changed or vanished file returns none.
    fn digest_pinned(
        &self,
        root: &Path,
        path: &RepoPath,
        expected: &Fingerprint,
    ) -> Result<Option<String>>;
    /// Start incremental extraction in a fresh directory.
    fn archive(&self, destination: &Path) -> Result<Box<dyn Archive>>;
}

/// A written path as seen from the outer working tree.
pub struct WorkingPath {
    /// The written path up to and including its first symbolic link, if any.
    /// Git for Windows reads a junction as a folder, so a junction is no link here.
    pub entry: RepoPath,
    /// Whether the path goes through a symbolic link or a junction, which can
    /// keep a written name that the folder stores in another case.
    pub link: bool,
    /// The first directory that has a `.git` entry for Git to check.
    pub checkout_candidate: Option<RepoPath>,
}

/// Host source IO adapter.
pub struct SystemDisk;

struct Extraction {
    destination: PathBuf,
    complete: bool,
}

impl Disk for SystemDisk {
    fn canonicalize(&self, path: &Path) -> Result<PathBuf> {
        dunce::canonicalize(path).git()
    }

    fn working_path(&self, root: &Path, path: &RepoPath) -> Result<WorkingPath> {
        let mut working = WorkingPath {
            entry: path.clone(),
            link: false,
            checkout_candidate: None,
        };
        if !host_path(path) {
            return Ok(working);
        }
        for prefix in path.prefixes() {
            let file = root.join(prefix);
            let Some(metadata) = working_metadata(&file)? else {
                break;
            };
            if metadata.is_symlink() {
                working.link = true;
                if !links::is_junction(&file) {
                    working.entry = RepoPath::parse(prefix)?;
                    break;
                }
            } else if !metadata.is_dir() {
                break;
            }
            if working.checkout_candidate.is_none()
                && working_metadata(&file.join(".git"))?.is_some()
            {
                working.checkout_candidate = Some(RepoPath::parse(prefix)?);
            }
        }
        Ok(working)
    }

    fn names(&self, folder: &Path) -> BTreeSet<String> {
        fs::read_dir(folder)
            .into_iter()
            .flatten()
            .filter_map(|entry| entry.ok()?.file_name().into_string().ok())
            .collect()
    }

    fn read(&self, root: &Path, path: &RepoPath, limit: usize) -> Result<Option<Vec<u8>>> {
        let Some((file, metadata)) = confined(root, path)? else {
            return Ok(None);
        };
        if metadata.len() > limit as u64 {
            return Err(Error::ByteLimit { limit });
        }
        let mut bytes = Vec::new();
        fs::File::open(file)
            .git()?
            .take(limit.saturating_add(1) as u64)
            .read_to_end(&mut bytes)
            .git()?;
        if bytes.len() > limit {
            return Err(Error::ByteLimit { limit });
        }
        Ok(Some(bytes))
    }

    fn fingerprint(&self, root: &Path, path: &RepoPath) -> Result<Option<Fingerprint>> {
        Ok(confined(root, path)?.map(|(_, metadata)| Fingerprint::of(&metadata)))
    }

    fn read_pinned(
        &self,
        root: &Path,
        path: &RepoPath,
        limit: usize,
        expected: &Fingerprint,
    ) -> Result<Option<Vec<u8>>> {
        match confined(root, path)? {
            Some((file, _)) => fingerprint::read_pinned(&file, limit, expected),
            None => Ok(None),
        }
    }

    fn digest_pinned(
        &self,
        root: &Path,
        path: &RepoPath,
        expected: &Fingerprint,
    ) -> Result<Option<String>> {
        match confined(root, path)? {
            Some((file, _)) => fingerprint::digest_pinned(&file, expected),
            None => Ok(None),
        }
    }

    fn archive(&self, destination: &Path) -> Result<Box<dyn Archive>> {
        fs::create_dir(destination).git()?;
        Ok(Box::new(Extraction {
            destination: destination.to_owned(),
            complete: false,
        }))
    }
}

impl Archive for Extraction {
    fn place(&mut self, path: &RepoPath, file: &Path, executable: bool) -> Result<()> {
        if path
            .as_str()
            .split('/')
            .any(|part| part.eq_ignore_ascii_case(".git"))
        {
            return Err(Error::InvalidPath {
                path: path.to_string(),
            });
        }
        if !host_path(path) {
            tracing::trace!(%path, "skipping a name unsupported by the host");
            return Ok(());
        }
        let path = self.destination.join(path.as_str());
        if let Some(parent) = path.parent() {
            fs::create_dir_all(parent).git()?;
        }
        if fs::symlink_metadata(&path).is_ok() {
            return Err(io::Error::from(ErrorKind::AlreadyExists)).git();
        }
        #[cfg(unix)]
        fs::set_permissions(
            file,
            fs::Permissions::from_mode(if executable { 0o755 } else { 0o644 }),
        )
        .git()?;
        #[cfg(not(unix))]
        let _ = executable;
        fs::rename(file, path).git()
    }

    fn finish(&mut self) -> Result<()> {
        self.complete = true;
        Ok(())
    }
}

impl Drop for Extraction {
    fn drop(&mut self) {
        if !self.complete {
            let _ = fs::remove_dir_all(&self.destination);
        }
    }
}

/// The regular file at `path` below `root`. A vanished file and a name that
/// the host cannot store return none. A link below the root or a nonregular
/// file is an error.
fn confined(root: &Path, path: &RepoPath) -> Result<Option<(PathBuf, fs::Metadata)>> {
    if !host_path(path) {
        tracing::trace!(path = %path, "skipping a name unsupported by the host");
        return Ok(None);
    }
    let file = root.join(path.as_str());
    for ancestor in file.ancestors().take_while(|ancestor| *ancestor != root) {
        let Some(metadata) = working_metadata(ancestor)? else {
            return Ok(None);
        };
        if metadata.is_symlink() {
            return Err(Error::NotRegular {
                path: path.to_string(),
            });
        }
    }
    let metadata = fs::metadata(&file).git()?;
    if !metadata.is_file() {
        return Err(Error::NotRegular {
            path: path.to_string(),
        });
    }
    Ok(Some((file, metadata)))
}

fn working_metadata(path: &Path) -> Result<Option<fs::Metadata>> {
    match fs::symlink_metadata(path) {
        Ok(metadata) => Ok(Some(metadata)),
        Err(error)
            if matches!(
                error.kind(),
                std::io::ErrorKind::NotFound | std::io::ErrorKind::NotADirectory
            ) =>
        {
            Ok(None)
        }
        Err(source) => Err(InternalError::Io { source }.into()),
    }
}

fn host_path(path: &RepoPath) -> bool {
    #[cfg(windows)]
    return path.as_str().split('/').all(|part| {
        let stem = part.split('.').next().unwrap_or("").to_ascii_lowercase();
        !part.contains([':', '\\', '<', '>', '"', '|', '?', '*'])
            && !part.ends_with(['.', ' '])
            && !part.chars().any(char::is_control)
            && !matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
            && !(stem.len() == 4
                && (stem.starts_with("com") || stem.starts_with("lpt"))
                && matches!(stem.as_bytes()[3], b'1'..=b'9'))
    });
    #[cfg(not(windows))]
    {
        let _ = path;
        true
    }
}
