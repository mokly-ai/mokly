//! The process default for temporary files when `TMPDIR` is set but not absolute.

use std::env;
use std::ffi::OsStr;
#[cfg(target_os = "macos")]
use std::ffi::OsString;
#[cfg(target_os = "macos")]
use std::os::unix::ffi::OsStringExt;
use std::path::{Path, PathBuf};

/// Keep the scratch files of every command out of the working directory.
///
/// Rust returns an empty or relative `TMPDIR` unchanged, and `tempfile` resolves it in
/// the working directory. In that case, set the `tempfile` default to the directory that
/// Rust uses when `TMPDIR` is not set. Only the first call in a process has an effect.
pub fn configure() {
    if let Some(root) = default_override(env::var_os("TMPDIR").as_deref(), unset_root) {
        let _ = tempfile::env::override_temp_dir(&root);
    }
}

fn default_override(tmpdir: Option<&OsStr>, unset_root: fn() -> PathBuf) -> Option<PathBuf> {
    tmpdir
        .is_some_and(|value| !Path::new(value).is_absolute())
        .then(unset_root)
}

#[cfg(not(target_os = "macos"))]
fn unset_root() -> PathBuf {
    PathBuf::from("/tmp")
}

/// The per-user directory, or `/tmp` when the system gives none, as in Rust.
#[cfg(target_os = "macos")]
fn unset_root() -> PathBuf {
    let mut path = vec![0_u8; libc::PATH_MAX as usize];
    // SAFETY: The buffer is live and writable for the length that the call gets.
    // `confstr` writes no more than that length.
    let length = unsafe {
        libc::confstr(
            libc::_CS_DARWIN_USER_TEMP_DIR,
            path.as_mut_ptr().cast(),
            path.len(),
        )
    };
    if length < 2 || length > path.len() {
        return PathBuf::from("/tmp");
    }
    path.truncate(length - 1);
    PathBuf::from(OsString::from_vec(path))
}

#[cfg(test)]
#[path = "_tests_/temporary_files_tests.rs"]
mod temporary_files_tests;
