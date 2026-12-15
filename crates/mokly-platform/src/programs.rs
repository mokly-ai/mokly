//! Program lookups that search only the absolute entries of a `PATH` value.
//!
//! A relative or empty `PATH` entry resolves in the current folder of the
//! parent or of the child, and that folder can be a work tree. These lookups
//! skip every such entry, so a program that only such an entry reaches is not
//! found. The caller starts the absolute path that a lookup returns, so the
//! operating system does no search of its own. A lookup that finds nothing
//! returns the error that `std::process::Command::spawn` gives for a missing
//! program, so the caller reports the same text as for a start that failed.

#[cfg(windows)]
use std::borrow::Cow;
use std::env;
use std::ffi::OsStr;
use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

#[cfg(unix)]
use rustix::fs::{Access, access};

/// The launcher extensions of Windows when `PATHEXT` is absent.
#[cfg(windows)]
const DEFAULT_EXTENSIONS: &str = ".COM;.EXE;.BAT;.CMD";

/// Find the first program called `name` on an absolute entry of `path`.
///
/// The entries keep the order that `std::env::split_paths` gives. Every entry
/// that is not absolute, the empty entry included, is skipped. `name` must be
/// exactly one normal path component, such as `git`; any other name is not
/// found. On Unix the candidate must be a regular file, after symbolic links,
/// that the process may execute. On Windows the candidate must be a file, and
/// a `name` with no extension gets `.exe`.
///
/// # Errors
///
/// Returns the error of `std::process::Command::spawn` for a missing program
/// when no absolute entry holds such a program.
pub fn find(name: &OsStr, path: &OsStr) -> io::Result<PathBuf> {
    if !is_bare_name(name) {
        return Err(not_found());
    }
    absolute_entries(path)
        .map(|directory| program_file(&directory, name))
        .find(|candidate| is_program(candidate))
        .ok_or_else(not_found)
}

/// Resolve a selected program, such as the value of `MOKLY_NODE_EXECUTABLE`.
///
/// An absolute `program` must pass the file check of [`find`]. A relative
/// `program` with a folder part, such as `bin/node`, resolves against
/// `current()`, which only this case calls. The result must be absolute and
/// pass the same check. A bare name, such as `node`, goes to [`find`].
///
/// # Errors
///
/// Returns the error of `current()` as it is. Returns the error of
/// `std::process::Command::spawn` for a missing program when the program does
/// not pass the check.
pub fn resolve(
    program: &Path,
    path: &OsStr,
    current: &dyn Fn() -> io::Result<PathBuf>,
) -> io::Result<PathBuf> {
    let candidate = if program.is_absolute() {
        program.to_owned()
    } else if program.components().count() > 1 {
        current()?.join(program)
    } else {
        return find(program.as_os_str(), path);
    };
    if candidate.is_absolute() && is_program(&candidate) {
        Ok(candidate)
    } else {
        Err(not_found())
    }
}

/// Find the first Windows launcher `{name}{extension}` on an absolute entry of `path`.
///
/// The search takes each absolute entry in order, and in each entry each
/// non-empty extension of `extensions`, the `PATHEXT` value, in order. `None`
/// means `.COM;.EXE;.BAT;.CMD`. The first candidate that is a file wins.
/// `name` must be exactly one normal path component.
///
/// # Errors
///
/// Returns the error of `std::process::Command::spawn` for a missing program
/// when no absolute entry holds such a launcher.
#[cfg(windows)]
pub fn find_launcher(
    name: &OsStr,
    path: &OsStr,
    extensions: Option<&OsStr>,
) -> io::Result<PathBuf> {
    if !is_bare_name(name) {
        return Err(not_found());
    }
    let extensions = extensions.map_or(Cow::Borrowed(DEFAULT_EXTENSIONS), OsStr::to_string_lossy);
    absolute_entries(path)
        .flat_map(|directory| {
            extensions
                .split(';')
                .filter(|extension| !extension.is_empty())
                .map(move |extension| {
                    let mut file = name.to_owned();
                    file.push(extension);
                    directory.join(file)
                })
        })
        .find(|candidate| is_file(candidate))
        .ok_or_else(not_found)
}

/// The absolute entries of `path`, in order.
fn absolute_entries(path: &OsStr) -> impl Iterator<Item = PathBuf> + '_ {
    env::split_paths(path).filter(|directory| directory.is_absolute())
}

/// Whether `name` is exactly one normal path component, with no separator.
fn is_bare_name(name: &OsStr) -> bool {
    let mut components = Path::new(name).components();
    matches!(
        (components.next(), components.next()),
        (Some(Component::Normal(part)), None) if part == name
    )
}

/// The candidate for `name` in `directory`.
#[cfg(not(windows))]
fn program_file(directory: &Path, name: &OsStr) -> PathBuf {
    directory.join(name)
}

/// The candidate for `name` in `directory`, with `.exe` when `name` has no extension.
#[cfg(windows)]
fn program_file(directory: &Path, name: &OsStr) -> PathBuf {
    let candidate = directory.join(name);
    if candidate.extension().is_none() {
        candidate.with_extension("exe")
    } else {
        candidate
    }
}

/// Whether `candidate` is a regular file, after symbolic links, that the process may execute.
#[cfg(unix)]
fn is_program(candidate: &Path) -> bool {
    is_file(candidate) && access(candidate, Access::EXEC_OK).is_ok()
}

/// Whether `candidate` is a file, after symbolic links.
#[cfg(not(unix))]
fn is_program(candidate: &Path) -> bool {
    is_file(candidate)
}

/// Whether `candidate` is a regular file, after symbolic links.
fn is_file(candidate: &Path) -> bool {
    fs::metadata(candidate).is_ok_and(|metadata| metadata.is_file())
}

/// The error of `std::process::Command::spawn` for a missing program.
#[cfg(unix)]
fn not_found() -> io::Error {
    io::Error::from_raw_os_error(libc::ENOENT)
}

/// The error of `std::process::Command::spawn` for a missing program.
#[cfg(not(unix))]
fn not_found() -> io::Error {
    io::Error::new(io::ErrorKind::NotFound, "program not found")
}
