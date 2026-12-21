//! The project environment files of a base, out of Bun's reach while Bun runs.
//!
//! Bun 1.2.0 to 1.4.3 ignore `--no-env-file`. They load `.env.production.local`,
//! `.env.local`, `.env.production`, and `.env` from the root that they select,
//! and a `BUN_INSTALL_CACHE_DIR` value in such a file outranks `--cache-dir`.
//! That root is the install folder or a folder above it, so before Bun starts,
//! each of these files in the install folder and in every folder above it, up
//! to the root of the private copy, moves to a free name in its own folder.
//! After Bun ends, each file moves back, so the retained entry keeps the base
//! files. A case-insensitive file system opens such a name in any letter case,
//! so the names match without ASCII case.

use std::ffi::OsStr;
use std::path::{Path, PathBuf};

use crate::ancestor_roots;
use crate::cache_types::Storage;
use crate::error::Result;

/// The environment files that a Bun install loads from its root.
const NAMES: [&str; 4] = [
    ".env.production.local",
    ".env.local",
    ".env.production",
    ".env",
];

/// The start of each free name that holds a hidden file.
const HIDDEN: &str = ".mokly-hidden-env-";

/// The files that `hide` moved: each original path with its hidden path.
#[must_use]
pub(crate) struct Hidden(Vec<(PathBuf, PathBuf)>);

/// Move the environment files of the install folder `directory` of the private
/// copy `copy`, and of each folder above it up to `copy`, to free names. When
/// a step fails, each file that moved before it moves back.
pub(crate) fn hide(storage: &dyn Storage, copy: &Path, directory: &str) -> Result<Hidden> {
    let mut hidden = Hidden(Vec::new());
    if let Err(error) = hide_all(storage, copy, directory, &mut hidden) {
        let _ = restore(storage, hidden);
        return Err(error);
    }
    Ok(hidden)
}

/// Move each hidden file back to its original path. A failed move does not
/// stop the others, and the first failure is the result.
pub(crate) fn restore(storage: &dyn Storage, hidden: Hidden) -> Result<()> {
    let mut result = Ok(());
    for (original, moved) in hidden.0.into_iter().rev() {
        let back = storage.rename(&moved, &original);
        if result.is_ok() {
            result = back;
        }
    }
    result
}

fn hide_all(
    storage: &dyn Storage,
    copy: &Path,
    directory: &str,
    hidden: &mut Hidden,
) -> Result<()> {
    for folder in ancestor_roots::directories(directory) {
        let folder = if folder.is_empty() {
            copy.to_owned()
        } else {
            copy.join(folder)
        };
        let names = storage.names(&folder)?;
        let mut index = 0_u64;
        for name in names
            .iter()
            .filter(|name| NAMES.iter().any(|loaded| same(name, loaded)))
        {
            let target = loop {
                let candidate = format!("{HIDDEN}{index}");
                index += 1;
                if !names.iter().any(|taken| same(taken, &candidate)) {
                    break folder.join(candidate);
                }
            };
            let source = folder.join(name);
            storage.rename(&source, &target)?;
            hidden.0.push((source, target));
        }
    }
    Ok(())
}

/// Whether an entry name equals `name` without ASCII case.
fn same(entry: &OsStr, name: &str) -> bool {
    entry
        .to_str()
        .is_some_and(|entry| entry.eq_ignore_ascii_case(name))
}
