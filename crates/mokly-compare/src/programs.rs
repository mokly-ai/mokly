//! Parent-side executable resolution that excludes every relative PATH entry.

#[cfg(windows)]
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::{env, process};

use mokly_platform::programs;

use crate::commands::Command;
use crate::error::{Error, Result};
use crate::node_executable::{NodeExecutable, SystemNodeExecutable};

/// The package managers whose child PATH holds only the absolute entries.
const MANAGERS: [&str; 3] = ["npm", "pnpm", "yarn"];

/// Build the command of `request` from a program on an absolute PATH entry.
///
/// `node` comes from `SystemNodeExecutable`. A manager gets the absolute
/// entries as its PATH, after the folder of a pinned Node. Any other program
/// resolves through `programs::resolve`: an absolute path starts after the file
/// check, a relative path resolves against the current folder of the parent,
/// and a bare name comes from an absolute entry. It keeps the inherited
/// environment.
pub(crate) fn command(request: &Command) -> Result<process::Command> {
    if request.program == "node" {
        return Ok(process::Command::new(SystemNodeExecutable.resolve()?));
    }
    let paths = env::var_os("PATH").unwrap_or_default();
    if !MANAGERS.iter().any(|name| request.program == *name) {
        return match programs::resolve(Path::new(&request.program), &paths, &env::current_dir) {
            Ok(program) => Ok(process::Command::new(program)),
            Err(_) => Err(Error::CommandUnavailable),
        };
    }
    let directories = env::split_paths(&paths)
        .filter(|path| path.is_absolute())
        .collect::<Vec<_>>();
    let prefix = request.node.as_deref().and_then(Path::parent);
    let child_paths = prefix.into_iter().chain(
        directories
            .iter()
            .map(PathBuf::as_path)
            .filter(|directory| Some(*directory) != prefix),
    );
    let path = match env::join_paths(child_paths) {
        Ok(path) => path,
        Err(_) => return Err(Error::CommandUnavailable),
    };
    #[cfg(unix)]
    let mut command = match programs::find(&request.program, &paths) {
        Ok(manager) => process::Command::new(manager),
        Err(_) => return Err(Error::CommandUnavailable),
    };
    #[cfg(windows)]
    let mut command = windows_manager(&request.program, &paths, request.node.as_deref())?;
    command.env("PATH", path);
    Ok(command)
}

/// Start a Windows manager through its first `PATHEXT` launcher on an absolute entry.
///
/// An `.exe` or `.com` launcher starts as it is. A `.cmd` launcher starts the
/// JavaScript entry of the manager beside it with the pinned Node, or else with
/// the first `node.exe` of the launcher folder and then of the absolute entries.
#[cfg(windows)]
fn windows_manager(
    manager: &OsStr,
    paths: &OsStr,
    pinned_node: Option<&Path>,
) -> Result<process::Command> {
    let extensions = env::var_os("PATHEXT");
    let Ok(launcher) = programs::find_launcher(manager, paths, extensions.as_deref()) else {
        return Err(Error::CommandUnavailable);
    };
    let extension = launcher
        .file_name()
        .and_then(|file| {
            file.as_encoded_bytes()
                .strip_prefix(manager.as_encoded_bytes())
        })
        .unwrap_or_default();
    if extension.eq_ignore_ascii_case(b".exe") || extension.eq_ignore_ascii_case(b".com") {
        return Ok(process::Command::new(launcher));
    }
    if !extension.eq_ignore_ascii_case(b".cmd") {
        return Err(Error::UnsupportedManager);
    }
    let candidates: &[&str] = match manager.to_str() {
        Some("npm") => &[
            "node_modules/npm/bin/npm-cli.js",
            "node_modules/corepack/dist/npm.js",
        ],
        Some("pnpm") => &[
            "node_modules/pnpm/bin/pnpm.cjs",
            "node_modules/pnpm/bin/pnpm.mjs",
            "node_modules/corepack/dist/pnpm.js",
        ],
        Some("yarn") => &[
            "node_modules/yarn/bin/yarn.js",
            "node_modules/@yarnpkg/cli-dist/bin/yarn.js",
            "node_modules/corepack/dist/yarn.js",
        ],
        _ => return Err(Error::UnsupportedManager),
    };
    let Some(directory) = launcher.parent() else {
        return Err(Error::CommandUnavailable);
    };
    let Some(cli) = candidates
        .iter()
        .map(|path| directory.join(path))
        .find(|path| path.is_file())
    else {
        return Err(Error::UnsupportedManager);
    };
    let local = directory.join("node.exe");
    let node = match pinned_node {
        Some(node) => node.to_owned(),
        None if local.is_file() => local,
        None => match programs::find(OsStr::new("node.exe"), paths) {
            Ok(node) => node,
            Err(_) => return Err(Error::CommandUnavailable),
        },
    };
    let mut command = process::Command::new(node);
    command.arg(cli);
    Ok(command)
}
