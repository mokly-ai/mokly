//! Install the embedded Mokly skill into one agent's skill folder.

use std::fs;
use std::io::{self, ErrorKind, Write};
#[cfg(unix)]
use std::os::unix::fs::PermissionsExt;
use std::path::Path;

use mokly_catalogue::front_matter_name;
use mokly_cli::fixed;
use mokly_cli::grammar::Agent;
use mokly_cli::redaction::Fixed;
use tempfile::NamedTempFile;
use thiserror::Error;

const SKILL: &str = include_str!("../../../skills/mokly/SKILL.md");

/// An agent's name and its skill path relative to the install root.
pub(super) struct Target {
    /// Value accepted by `--agent`.
    pub(super) agent: Agent,
    /// Name to print in the install result.
    pub(super) name: Fixed,
    /// Path under the install root with slash separators on every platform.
    pub(super) path: Fixed,
}

/// Installation targets in the order in which the command handles them.
pub(super) const TARGETS: [Target; 2] = [
    Target {
        agent: Agent::Claude,
        name: fixed!("Claude Code"),
        path: fixed!(".claude/skills/mokly/SKILL.md"),
    },
    Target {
        agent: Agent::Codex,
        name: fixed!("Codex"),
        path: fixed!(".agents/skills/mokly/SKILL.md"),
    },
];

/// An existing skill path with its readable contents and regular-file permissions.
pub(super) struct ExistingSkill {
    bytes: Option<Vec<u8>>,
    permissions: Option<fs::Permissions>,
}

/// Install into an absent path or replace the inspected entry.
pub(super) enum WriteMode {
    /// Create under the normal file permissions of the process.
    Create,
    /// Replace while preserving the permissions of a regular file.
    Replace(Option<fs::Permissions>),
}

/// File operations used to find the root and install a skill.
pub(super) trait Files {
    /// Check for a `.git` entry without opening the repository.
    fn has_git_entry(&self, folder: &Path) -> bool;
    /// Read the current skill or report an absent or unreadable entry.
    fn inspect_skill(&self, path: &Path) -> io::Result<Option<ExistingSkill>>;
    /// Install the bytes atomically using the selected write mode.
    fn write_skill(&self, path: &Path, bytes: &[u8], mode: WriteMode) -> io::Result<()>;
}

/// File operations on the local machine.
pub(super) struct SystemFiles;

impl Files for SystemFiles {
    fn has_git_entry(&self, folder: &Path) -> bool {
        fs::symlink_metadata(folder.join(".git")).is_ok()
    }

    fn inspect_skill(&self, path: &Path) -> io::Result<Option<ExistingSkill>> {
        let metadata = match fs::symlink_metadata(path) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(error),
        };
        if metadata.is_dir() {
            return Err(io::Error::new(ErrorKind::IsADirectory, "it is a folder"));
        }
        let regular = metadata.is_file();
        let bytes = if regular || (metadata.is_symlink() && path.is_file()) {
            fs::read(path).ok()
        } else {
            None
        };
        let permissions = regular.then(|| metadata.permissions());
        Ok(Some(ExistingSkill { bytes, permissions }))
    }

    fn write_skill(&self, path: &Path, bytes: &[u8], mode: WriteMode) -> io::Result<()> {
        let folder = path
            .parent()
            .ok_or_else(|| io::Error::other("the skill path has no parent folder"))?;
        fs::create_dir_all(folder)?;
        let mut temporary = match mode {
            WriteMode::Create => fresh_tempfile(folder)?,
            WriteMode::Replace(_) => NamedTempFile::new_in(folder)?,
        };
        temporary.write_all(bytes)?;
        let result = match mode {
            WriteMode::Create => temporary.persist_noclobber(path),
            WriteMode::Replace(permissions) => {
                if let Some(permissions) = permissions {
                    temporary.as_file().set_permissions(permissions)?;
                }
                temporary.persist(path)
            }
        };
        match result {
            Ok(_) => Ok(()),
            Err(error) => Err(error.error),
        }
    }
}

#[cfg(unix)]
fn fresh_tempfile(folder: &Path) -> io::Result<NamedTempFile> {
    tempfile::Builder::new()
        .permissions(fs::Permissions::from_mode(0o666))
        .tempfile_in(folder)
}

#[cfg(not(unix))]
fn fresh_tempfile(folder: &Path) -> io::Result<NamedTempFile> {
    NamedTempFile::new_in(folder)
}

/// A successful installation or an existing copy of the same bytes.
pub(super) enum Outcome {
    /// The command wrote the skill.
    Installed,
    /// The skill already has the same bytes as the embedded copy.
    Current,
}

/// Failure to install the skill at the selected path.
#[derive(Debug, Error)]
pub(super) enum InstallError {
    /// The existing entry needs `--force` before a replacement.
    #[error("[mokly-cli/agents-install] the file holds another skill")]
    OtherSkill,
    /// The command could not inspect or write the target path.
    #[error("[mokly-cli/agents-install] could not install the skill: {source}")]
    Write { source: io::Error },
}

/// Find the closest ancestor with a `.git` entry, or use the current folder.
pub(super) fn project_root<'a>(current: &'a Path, files: &dyn Files) -> &'a Path {
    current
        .ancestors()
        .find(|folder| files.has_git_entry(folder))
        .unwrap_or(current)
}

/// Install at one target and protect another skill unless `force` is set.
pub(super) fn install(
    files: &dyn Files,
    path: &Path,
    force: bool,
) -> Result<Outcome, InstallError> {
    let existing = match files.inspect_skill(path) {
        Ok(existing) => existing,
        Err(source) => return Err(InstallError::Write { source }),
    };
    let mode = match existing {
        None => WriteMode::Create,
        Some(existing) => {
            let bytes = existing.bytes.as_deref();
            if bytes == Some(SKILL.as_bytes()) {
                return Ok(Outcome::Current);
            }
            if !force
                && bytes
                    .and_then(|bytes| str::from_utf8(bytes).ok())
                    .and_then(front_matter_name)
                    .as_deref()
                    != Some("mokly")
            {
                return Err(InstallError::OtherSkill);
            }
            WriteMode::Replace(existing.permissions)
        }
    };
    match files.write_skill(path, SKILL.as_bytes(), mode) {
        Ok(()) => Ok(Outcome::Installed),
        Err(source) => Err(InstallError::Write { source }),
    }
}
