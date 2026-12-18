//! Write the `gh` wrapper of the agent processes and the environment file that
//! puts it first on their `PATH`.
//!
//! The wrapper is a shell script in a `bin` folder of the run folder. It
//! replaces itself with the `gh` helper of the Mokly binary, which gives the
//! real `gh` the GitHub token of the current turn for that one call.

use std::ffi::OsStr;
use std::fs::{self, DirBuilder, OpenOptions, Permissions};
use std::io::{self, Write};
use std::iter;
use std::os::unix::ffi::OsStrExt;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::path::{Path, PathBuf};

use mokly_model::fixed;
use mokly_platform::programs;
use thiserror::Error;

use crate::redaction::Message;

use super::helpers::GH_ARGS;

/// Prepare the `gh` that each agent process finds first on its `PATH`.
pub trait GhWrapper: Send + Sync {
    /// Find the real `gh` on the absolute entries of `path`. When one exists,
    /// write into `folder` the wrapper that runs `executable` as the `gh`
    /// helper, and the environment file whose `PATH` holds the wrapper folder
    /// and then `path` unchanged. Return that environment file. Return `None`
    /// and write nothing when `path` holds no real `gh`.
    fn write(
        &self,
        folder: &Path,
        executable: &Path,
        path: &OsStr,
    ) -> Result<Option<PathBuf>, GhWrapperError>;
}

/// Write the wrapper and the environment file with private modes.
pub struct SystemGhWrapper;

/// Why the `gh` wrapper could not be prepared.
#[derive(Debug, Error)]
pub enum GhWrapperError {
    /// The wrapper folder cannot be an entry of `PATH` in the environment file.
    #[error("[mokly-cli/connect] the run folder cannot be a PATH entry")]
    Folder,
    /// `PATH` cannot be a value of the environment file.
    #[error("[mokly-cli/connect] the PATH cannot be written to the environment file")]
    Path,
    /// A file or the folder could not be written.
    #[error("[mokly-cli/connect] {source}")]
    Write {
        /// The file operation error.
        source: io::Error,
    },
}

impl GhWrapperError {
    /// Give the reason for the Connect warning.
    pub(in crate::connect) fn reason(&self) -> Message {
        match self {
            Self::Folder => Message::from(fixed!("the run folder cannot be a PATH entry")),
            Self::Path => {
                Message::from(fixed!("the PATH cannot be written to the environment file"))
            }
            Self::Write { source } => Message::new().input(source),
        }
    }
}

impl GhWrapper for SystemGhWrapper {
    fn write(
        &self,
        folder: &Path,
        executable: &Path,
        path: &OsStr,
    ) -> Result<Option<PathBuf>, GhWrapperError> {
        let Ok(gh) = programs::find(OsStr::new("gh"), path) else {
            return Ok(None);
        };
        let bin = wrapper_folder(folder);
        let line = path_line(&bin, path)?;
        let environment = folder.join("agent.env");
        match write(&bin, &script(executable, &gh), &environment, &line) {
            Ok(()) => Ok(Some(environment)),
            Err(source) => Err(GhWrapperError::Write { source }),
        }
    }
}

/// The folder of the wrapper inside the run folder `folder`. The environment
/// file puts this folder first on `PATH`.
pub fn wrapper_folder(folder: &Path) -> PathBuf {
    folder.join("bin")
}

/// Give the `PATH` line of the environment file: the wrapper folder, then
/// `path` unchanged.
///
/// The runner reads the file as UTF-8, ends each assignment at a line feed,
/// trims each value, and strips one pair of quotes from it. So the value
/// stands in double quotes, which keep its first and last characters. A
/// folder or a `PATH` that is not Unicode or that holds a line feed cannot go
/// in the file, and the folder also cannot hold the `:` between two entries.
fn path_line(bin: &Path, path: &OsStr) -> Result<String, GhWrapperError> {
    let bin = bin
        .to_str()
        .filter(|bin| !bin.contains([':', '\n']))
        .ok_or(GhWrapperError::Folder)?;
    let path = path
        .to_str()
        .filter(|path| !path.contains('\n'))
        .ok_or(GhWrapperError::Path)?;
    Ok(format!("PATH=\"{bin}:{path}\"\n"))
}

/// Give the wrapper, which replaces itself with the `gh` helper of
/// `executable` and passes its own arguments after the real `gh`.
///
/// Each word stands in single quotes, which keep every byte but the single
/// quote. A single quote closes the quotes, adds an escaped quote, and opens
/// them again.
fn script(executable: &Path, gh: &Path) -> Vec<u8> {
    let mut script = b"#!/bin/sh\nexec".to_vec();
    let words = iter::once(executable.as_os_str())
        .chain(GH_ARGS.map(OsStr::new))
        .chain(iter::once(gh.as_os_str()));
    for word in words {
        script.extend_from_slice(b" '");
        for &byte in word.as_bytes() {
            if byte == b'\'' {
                script.extend_from_slice(b"'\\''");
            } else {
                script.push(byte);
            }
        }
        script.push(b'\'');
    }
    script.extend_from_slice(b" \"$@\"\n");
    script
}

/// Create the wrapper folder with the wrapper, then the environment file.
fn write(bin: &Path, script: &[u8], environment: &Path, line: &str) -> io::Result<()> {
    DirBuilder::new().mode(0o700).create(bin)?;
    fs::set_permissions(bin, Permissions::from_mode(0o700))?;
    private_file(&bin.join("gh"), script, 0o700)?;
    private_file(environment, line.as_bytes(), 0o600)
}

/// Create a new file with exactly `mode`, whatever the file mode creation
/// mask, and write `contents` into it.
fn private_file(path: &Path, contents: &[u8], mode: u32) -> io::Result<()> {
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(mode)
        .open(path)?;
    file.set_permissions(Permissions::from_mode(mode))?;
    file.write_all(contents)
}
