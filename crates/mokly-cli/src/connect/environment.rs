//! Filter the search paths that Connect passes to its children.

use std::env;
use std::ffi::{OsStr, OsString};
use std::os::unix::ffi::OsStrExt;
use std::path::Path;

/// The way a Connect environment variable stores paths.
#[derive(Clone, Copy)]
pub enum SearchPathForm {
    /// A list separated by the listed bytes.
    List(&'static [u8]),
    /// A single path value.
    Value,
    /// A Bash startup path without expansion syntax.
    ///
    /// Bash expands this value before it reads the file, so `$` and backquotes
    /// could execute code from the current folder.
    BashEnv,
}

/// Search variables and the separators or single-value form that they use.
pub const SEARCH_PATHS: [(&str, SearchPathForm); 17] = [
    ("PATH", SearchPathForm::List(b":")),
    ("LD_LIBRARY_PATH", SearchPathForm::List(b":;")),
    ("LD_PRELOAD", SearchPathForm::List(b": ")),
    ("LD_AUDIT", SearchPathForm::List(b":")),
    ("DYLD_LIBRARY_PATH", SearchPathForm::List(b":")),
    ("DYLD_FRAMEWORK_PATH", SearchPathForm::List(b":")),
    ("DYLD_FALLBACK_LIBRARY_PATH", SearchPathForm::List(b":")),
    ("DYLD_FALLBACK_FRAMEWORK_PATH", SearchPathForm::List(b":")),
    ("DYLD_VERSIONED_LIBRARY_PATH", SearchPathForm::List(b":")),
    ("DYLD_VERSIONED_FRAMEWORK_PATH", SearchPathForm::List(b":")),
    ("DYLD_INSERT_LIBRARIES", SearchPathForm::List(b":")),
    ("GCONV_PATH", SearchPathForm::List(b":")),
    ("PYTHONPATH", SearchPathForm::List(b":")),
    ("NODE_PATH", SearchPathForm::List(b":")),
    ("PYTHONHOME", SearchPathForm::List(b":")),
    ("PYTHONUSERBASE", SearchPathForm::Value),
    ("BASH_ENV", SearchPathForm::BashEnv),
];

/// Return the absolute entries in order, or `None` when none remain.
pub fn absolute_entries(value: &OsStr, form: SearchPathForm) -> Option<OsString> {
    match form {
        SearchPathForm::List(separators) => {
            let mut entries = value
                .as_bytes()
                .split(|byte| separators.contains(byte))
                .map(OsStr::from_bytes)
                .filter(|entry| Path::new(entry).is_absolute())
                .peekable();
            entries.peek()?;
            env::join_paths(entries).ok()
        }
        SearchPathForm::Value => Path::new(value).is_absolute().then(|| value.to_os_string()),
        SearchPathForm::BashEnv => {
            let bytes = value.as_bytes();
            if bytes.contains(&b'$') || bytes.contains(&b'`') {
                None
            } else {
                Path::new(value).is_absolute().then(|| value.to_os_string())
            }
        }
    }
}

#[cfg(test)]
#[path = "_tests_/environment_tests.rs"]
mod environment_tests;
