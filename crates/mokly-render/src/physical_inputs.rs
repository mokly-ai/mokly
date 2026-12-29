//! Read cache-only filesystem observations outside the logical source tree.

use std::fs::{self, File};
use std::io::{self, ErrorKind};
use std::path::{Path, PathBuf};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_sidecar::compiled::{PhysicalEntry, PhysicalInput, ReuseEvidence};
use mokly_source_interface::error::{Result, SourceError};
use mokly_source_interface::read_states::FileStates;
use mokly_source_interface::stream::{OpenedSource, SourceStream};

use crate::{physical_entries, plan_directory};

/// Physical reads used only to decide whether an earlier compilation remains current.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = PhysicalInputsMock))]
pub trait PhysicalInputs: Send + Sync {
    /// Compare one observation. Read errors must reject reuse, including recorded absence.
    fn matches(&self, path: &Path, expected: &PhysicalInput) -> Result<bool>;
    /// Whether `path` is a link with the `written` target, or whether nothing is there for none.
    fn matches_link(&self, path: &Path, written: Option<&Path>) -> Result<bool>;
    /// Whether the folder at `path` has the real path `directory`. A folder that is gone keeps its own
    /// path.
    fn leads_to(&self, path: &Path, directory: &Path) -> Result<bool>;
    /// Compare a plan directory using proved names. Other readers retain full checks.
    fn matches_candidates(
        &self,
        path: &Path,
        expected: &PhysicalInput,
        names: &[String],
    ) -> Result<bool> {
        let _ = names;
        self.matches(path, expected)
    }
}

/// Native filesystem reader. File content checks retain one 64 KiB streaming buffer.
pub struct SystemPhysicalInputs;

impl PhysicalInputs for SystemPhysicalInputs {
    fn matches(&self, path: &Path, expected: &PhysicalInput) -> Result<bool> {
        checked_result(path, self.read(path, expected))
    }

    fn matches_link(&self, path: &Path, written: Option<&Path>) -> Result<bool> {
        let Some(written) = written else {
            return checked_result(path, leads_nowhere(path));
        };
        checked_result(
            path,
            link_target(path).map(|now| now.as_deref() == Some(written)),
        )
    }

    fn leads_to(&self, path: &Path, directory: &Path) -> Result<bool> {
        let real = match dunce::canonicalize(path) {
            Err(error)
                if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) =>
            {
                Ok(path.into())
            }
            real => real,
        };
        checked_result(path, real.map(|real: PathBuf| real == directory))
    }

    fn matches_candidates(
        &self,
        path: &Path,
        expected: &PhysicalInput,
        names: &[String],
    ) -> Result<bool> {
        if !matches!(expected, PhysicalInput::Directory { .. }) {
            return self.matches(path, expected);
        }
        checked_result(path, plan_directory::matches(path, expected, names))
    }
}

impl SystemPhysicalInputs {
    fn read(&self, path: &Path, expected: &PhysicalInput) -> io::Result<bool> {
        match expected {
            PhysicalInput::FilePath => {
                Ok(fs::metadata(path)?.is_file() && Path::new(&real_path(path)?) == path)
            }
            PhysicalInput::Absent => match fs::symlink_metadata(path) {
                Err(error)
                    if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) =>
                {
                    Ok(true)
                }
                Err(error) => Err(error),
                Ok(_) => Ok(false),
            },
            PhysicalInput::NoFile => no_file(path),
            PhysicalInput::State { state } => {
                let now = WorkingTree.state(path).ok().flatten();
                Ok(now == Some(state.clone().into()))
            }
            PhysicalInput::File { digest } => {
                if Path::new(&real_path(path)?) != path {
                    return Ok(false);
                }
                let file = File::open(path)?;
                let metadata = file.metadata()?;
                if !metadata.is_file() {
                    return Ok(false);
                }
                let mut stream = OpenedSource {
                    reader: Box::new(file),
                    length: metadata.len(),
                };
                Ok(stream.copy_verified(path, digest, &mut io::sink()).is_ok())
            }
            PhysicalInput::Directory { entries } => {
                let mut actual = Vec::new();
                for entry in fs::read_dir(path)? {
                    if actual.len() >= entries.len() {
                        return Ok(false);
                    }
                    let entry = entry?;
                    let (kind, target) = physical_entries::facts(&entry)?;
                    actual.push(PhysicalEntry {
                        name: entry
                            .file_name()
                            .to_str()
                            .ok_or(io::Error::from(ErrorKind::InvalidData))?
                            .to_owned(),
                        kind,
                        target,
                    });
                }
                actual.sort_by(|a, b| a.name.cmp(&b.name));
                Ok(&actual == entries && Path::new(&real_path(path)?) == path)
            }
            PhysicalInput::Spellings { entries } => {
                physical_entries::spellings_match(path, entries)
            }
            PhysicalInput::Link { target } if Path::new(target) == path => skipped_link(path),
            PhysicalInput::Link { target } => {
                Ok(fs::symlink_metadata(path)?.file_type().is_symlink()
                    && real_path(path)? == *target)
            }
        }
    }
}

/// Whether `path` is neither a directory nor a link, so that no way to a folder leads through it.
/// The way led to `path` through real folders only. When a link replaced one of them, the way
/// leads to another place, also when an equal name stands there.
fn leads_nowhere(path: &Path) -> io::Result<bool> {
    match fs::symlink_metadata(path) {
        Ok(entry) => Ok(!entry.is_dir() && !entry.is_symlink() && !behind_link(path)?),
        Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
            Ok(!behind_link(path)?)
        }
        Err(error) => Err(error),
    }
}

/// Whether a link leads to the nearest folder above `path` that exists, or stands below that folder
/// and leads nowhere.
fn behind_link(path: &Path) -> io::Result<bool> {
    for folder in path.ancestors().skip(1) {
        match dunce::canonicalize(folder) {
            Ok(real) => return Ok(real != folder),
            Err(_) if fs::symlink_metadata(folder).is_ok_and(|entry| entry.is_symlink()) => {
                return Ok(true);
            }
            Err(error)
                if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {}
            Err(error) => return Err(error),
        }
    }
    Ok(false)
}

/// The written target of a link, or none for another entry and for a missing one. Windows gives
/// an absolute target with a prefix that Node leaves out.
fn link_target(path: &Path) -> io::Result<Option<PathBuf>> {
    match fs::symlink_metadata(path) {
        Ok(entry) if entry.file_type().is_symlink() => {
            Ok(Some(dunce::simplified(&fs::read_link(path)?).to_owned()))
        }
        Ok(_) => Ok(None),
        Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
            Ok(None)
        }
        Err(error) => Err(error),
    }
}

/// Keep the physical input path and operation on each native read error.
pub(crate) fn checked_result<T>(path: &Path, result: io::Result<T>) -> Result<T> {
    match result {
        Ok(value) => Ok(value),
        Err(source) => Err(SourceError::Io {
            operation: "check physical compilation input",
            path: path.into(),
            source,
        }),
    }
}

/// A link whose target is its own path records that esbuild skips the link, because the link
/// reaches a folder or nothing.
fn skipped_link(path: &Path) -> io::Result<bool> {
    Ok(fs::symlink_metadata(path)?.file_type().is_symlink() && no_file(path)?)
}

/// A path that esbuild does not select as a file, because it reaches a folder or nothing.
fn no_file(path: &Path) -> io::Result<bool> {
    match fs::metadata(path) {
        Ok(reached) => Ok(reached.is_dir()),
        Err(error) if matches!(error.kind(), ErrorKind::NotFound | ErrorKind::NotADirectory) => {
            Ok(true)
        }
        Err(error) => Err(error),
    }
}

pub(crate) fn real_path(path: &Path) -> io::Result<String> {
    let real = dunce::canonicalize(path)?;
    match real.into_os_string().into_string() {
        Ok(real) => Ok(real),
        Err(_) => Err(io::Error::from(ErrorKind::InvalidData)),
    }
}

pub(crate) fn current(evidence: &ReuseEvidence, reader: &dyn PhysicalInputs) -> bool {
    evidence.captured() && entries_current(evidence, reader)
}

/// Compare eligible marked file observations without admitting them to full reuse.
pub(crate) fn marked_current(evidence: &ReuseEvidence, reader: &dyn PhysicalInputs) -> bool {
    evidence.serve_edit() && entries_current(evidence, reader)
}

fn entries_current(evidence: &ReuseEvidence, reader: &dyn PhysicalInputs) -> bool {
    evidence
        .inputs
        .iter()
        .all(|(path, expected)| reader.matches(Path::new(path), expected).unwrap_or(false))
}

/// The captured links that have another target now, each with the target that it had. A failed
/// read gives no link.
pub(crate) fn moved_links<'e>(
    evidence: &'e ReuseEvidence,
    reader: &dyn PhysicalInputs,
) -> Vec<&'e Path> {
    evidence
        .inputs
        .iter()
        .filter_map(|(path, expected)| match expected {
            PhysicalInput::Link { target } => {
                let moved = matches!(reader.matches(Path::new(path), expected), Ok(false));
                moved.then_some([Path::new(path), Path::new(target)])
            }
            _ => None,
        })
        .flatten()
        .collect()
}

#[cfg(test)]
#[path = "_tests_/physical_inputs_tests.rs"]
mod physical_inputs_tests;
