//! Filter the search paths that Connect passes to its children.

use std::env;
use std::ffi::{OsStr, OsString};
use std::os::unix::ffi::OsStrExt;

/// Search path variables and their additional separators beyond colon.
pub const SEARCH_PATHS: [(&str, Option<u8>); 2] = [("PATH", None), ("LD_LIBRARY_PATH", Some(b';'))];

/// Return the absolute entries in order, or `None` when none remain.
pub fn absolute_entries(value: &OsStr, additional_separator: Option<u8>) -> Option<OsString> {
    let mut entries = value
        .as_bytes()
        .split(|byte| Some(*byte) == additional_separator)
        .flat_map(|part| env::split_paths(OsStr::from_bytes(part)))
        .filter(|entry| entry.is_absolute())
        .peekable();
    entries.peek()?;
    env::join_paths(entries).ok()
}

#[cfg(test)]
#[path = "_tests_/environment_tests.rs"]
mod environment_tests;
