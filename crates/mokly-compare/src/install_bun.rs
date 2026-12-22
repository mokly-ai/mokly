//! Bun installs from the root that Bun selects.
//!
//! Bun moves from a nested package to the first folder above it whose
//! manifest has `workspaces`, when that field lists the package, and reads the
//! lockfile, `bunfig.toml`, `.npmrc`, and environment files of that root. So
//! before each Bun install, `bun pm bin` names that root, with the executable,
//! the environment, and the bounds of the install. The install runs when Bun
//! selects the Bun root itself. A Bun root that Bun moves to another root of
//! the plan starts no install. The base keeps tier two only when that other
//! root is a Bun root that installs as itself, because its install covers the
//! moved root. Any other root, and output that names no root, keep the
//! fallback tier at once, because Mokly checked neither the lockfile nor the
//! settings of that root. Both commands run while the base environment files
//! are hidden.
//!
//! Bun opens `bunfig.toml` and `.npmrc` of its root by name. On a file system
//! that ignores letter case, that open also finds a tracked file whose name
//! differs in case, which no check read. So before the first Bun command,
//! each of these files must open with the bytes that Mokly checked, or with
//! none when Mokly checked none. Any other file keeps the fallback tier.

use std::ffi::{OsStr, OsString};
#[cfg(unix)]
use std::os::unix::ffi::OsStrExt;
use std::path::{Path, PathBuf};

use crate::bun_environment;
use crate::error::{Error, Result};
use crate::install::Install;
use crate::manager::Root;
use crate::manager_command;
use crate::manager_plan;

/// The project files that Bun reads from the root that it selects.
const PROJECT_FILES: [&str; 2] = ["bunfig.toml", ".npmrc"];

/// The arguments that print the `node_modules/.bin` folder of the root that
/// Bun selects.
const SELECTED_ROOT: [&str; 3] = ["pm", "bin", "--no-env-file"];

/// The canonical Bun roots that installed as themselves, and the roots of the
/// plan that a Bun root without its own install relies on.
#[derive(Default)]
pub(crate) struct Selections {
    installed: Vec<PathBuf>,
    relied: Vec<PathBuf>,
}

impl Selections {
    /// Fail unless each root that a Bun root relies on installed as itself.
    pub(crate) fn check(&self) -> Result<()> {
        if self.relied.iter().all(|root| self.installed.contains(root)) {
            Ok(())
        } else {
            Err(Error::UnsupportedManager)
        }
    }
}

/// Install the Bun root `root` of the private copy `destination` when Bun
/// selects it. The base environment files come back on every result.
pub(crate) fn install(
    install: &Install,
    root: &Root,
    destination: &Path,
    selections: &mut Selections,
) -> Result<()> {
    let storage = install.owner.storage.as_ref();
    for name in PROJECT_FILES {
        let opened = storage.read(&destination.join(&root.directory).join(name))?;
        let checked = manager_plan::file(&install.request.base, &root.directory, name);
        if opened.as_deref() != checked {
            let path = manager_plan::path(&root.directory, name);
            return Err(Error::InvalidInput { path });
        }
    }
    let hidden = bun_environment::hide(storage, destination, &root.directory)?;
    let result = select(install, root, destination, selections);
    let restored = bun_environment::restore(storage, hidden);
    result.and(restored)
}

fn select(
    install: &Install,
    root: &Root,
    destination: &Path,
    selections: &mut Selections,
) -> Result<()> {
    let storage = install.owner.storage.as_ref();
    let arguments = SELECTED_ROOT.iter().map(OsString::from).collect();
    let output = install.run(root, destination, arguments)?;
    let Some(selected) = selected_root(&output) else {
        return Err(Error::UnsupportedManager);
    };
    let Some(selected) = storage.canonical(&selected)? else {
        return Err(Error::UnsupportedManager);
    };
    let folder = |directory: &str| storage.canonical(&destination.join(directory));
    if folder(&root.directory)?.as_ref() == Some(&selected) {
        let scripts = install.request.install_scripts;
        let arguments = manager_command::arguments(root, destination, scripts);
        install.run(root, destination, arguments)?;
        selections.installed.push(selected);
        return Ok(());
    }
    for other in &install.roots {
        if folder(&other.directory)?.as_ref() == Some(&selected) {
            selections.relied.push(selected);
            return Ok(());
        }
    }
    Err(Error::UnsupportedManager)
}

/// The root whose `node_modules/.bin` folder the one output line of
/// `bun pm bin` names, or none for any other output. The line can end in a
/// Windows line end.
fn selected_root(output: &[u8]) -> Option<PathBuf> {
    let line = output.strip_suffix(b"\n").unwrap_or(output);
    let line = line.strip_suffix(b"\r").unwrap_or(line);
    if line.contains(&b'\n') {
        return None;
    }
    let bin = Path::new(text(line)?);
    let modules = bin.parent()?;
    if !bin.is_absolute() || bin.file_name()? != ".bin" || modules.file_name()? != "node_modules" {
        return None;
    }
    modules.parent().map(Path::to_owned)
}

/// The path text of an output line. Unix paths are bytes. Bun writes a
/// Windows path as UTF-8.
#[cfg(unix)]
fn text(line: &[u8]) -> Option<&OsStr> {
    Some(OsStr::from_bytes(line))
}

#[cfg(not(unix))]
fn text(line: &[u8]) -> Option<&OsStr> {
    str::from_utf8(line).ok().map(OsStr::new)
}

#[cfg(test)]
#[path = "_tests_/bun_root_tests.rs"]
mod bun_root_tests;

#[cfg(test)]
#[path = "_tests_/bun_project_file_tests.rs"]
mod bun_project_file_tests;
