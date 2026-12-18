//! Install the embedded Mokly skill into one agent's skill folder.

use std::fs;
use std::io::{self, ErrorKind, Write};
use std::path::Path;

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

/// State of the skill path before the install.
pub(super) enum ExistingSkill {
    /// The path does not exist.
    Missing,
    /// The file was read.
    Bytes(Vec<u8>),
    /// An entry exists but its contents could not be read.
    Unreadable,
}

/// File operations used to find the root and install a skill.
pub(super) trait Files {
    /// Check for a `.git` entry without opening the repository.
    fn has_git_entry(&self, folder: &Path) -> bool;
    /// Read the current skill or report an absent or unreadable entry.
    fn inspect_skill(&self, path: &Path) -> io::Result<ExistingSkill>;
    /// Install the bytes atomically. Overwrite only when `replace` permits it.
    fn write_skill(&self, path: &Path, bytes: &[u8], replace: bool) -> io::Result<()>;
}

/// File operations on the local machine.
pub(super) struct SystemFiles;

impl Files for SystemFiles {
    fn has_git_entry(&self, folder: &Path) -> bool {
        fs::symlink_metadata(folder.join(".git")).is_ok()
    }

    fn inspect_skill(&self, path: &Path) -> io::Result<ExistingSkill> {
        let metadata = match fs::symlink_metadata(path) {
            Ok(metadata) => metadata,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(ExistingSkill::Missing),
            Err(error) => return Err(error),
        };
        if (metadata.is_file() || (metadata.is_symlink() && path.is_file()))
            && let Ok(bytes) = fs::read(path)
        {
            return Ok(ExistingSkill::Bytes(bytes));
        }
        Ok(ExistingSkill::Unreadable)
    }

    fn write_skill(&self, path: &Path, bytes: &[u8], replace: bool) -> io::Result<()> {
        let folder = path
            .parent()
            .ok_or_else(|| io::Error::other("the skill path has no parent folder"))?;
        fs::create_dir_all(folder)?;
        let mut temporary = NamedTempFile::new_in(folder)?;
        temporary.write_all(bytes)?;
        let result = if replace {
            temporary.persist(path)
        } else {
            temporary.persist_noclobber(path)
        };
        match result {
            Ok(_) => Ok(()),
            Err(error) => Err(error.error),
        }
    }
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
    let replace = match existing {
        ExistingSkill::Missing => false,
        ExistingSkill::Bytes(bytes) if bytes == SKILL.as_bytes() => return Ok(Outcome::Current),
        ExistingSkill::Bytes(bytes) if force || has_mokly_name(&bytes) => true,
        ExistingSkill::Unreadable if force => true,
        ExistingSkill::Bytes(_) | ExistingSkill::Unreadable => {
            return Err(InstallError::OtherSkill);
        }
    };
    match files.write_skill(path, SKILL.as_bytes(), replace) {
        Ok(()) => Ok(Outcome::Installed),
        Err(source) => Err(InstallError::Write { source }),
    }
}

/// Look for an exact name line in the first closed front matter block.
fn has_mokly_name(bytes: &[u8]) -> bool {
    let Ok(text) = str::from_utf8(bytes) else {
        return false;
    };
    let mut lines = text
        .split('\n')
        .map(|line| line.strip_suffix('\r').unwrap_or(line));
    if lines.next() != Some("---") {
        return false;
    }
    let mut found = false;
    for line in lines {
        if line == "---" {
            return found;
        }
        if let Some(name) = line.trim().strip_prefix("name:") {
            found |= matches!(
                name.trim_start_matches(' '),
                "mokly" | "\"mokly\"" | "'mokly'"
            );
        }
    }
    false
}

#[cfg(test)]
#[path = "_tests_/agents_install_tests.rs"]
mod agents_install_tests;
