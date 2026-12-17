//! Relative POSIX paths for the configuration, scripts and output.

use std::path::{Path, PathBuf};

use mokly_catalogue::config::relative;

use super::error::{InitError, PathProblem};

/// Find the relative path between two normalized absolute paths.
pub(super) fn between(path: &Path, from: &Path) -> Result<String, InitError> {
    let Some(common) = from.ancestors().find(|parent| path.starts_with(parent)) else {
        return Err(InitError::path(path, PathProblem::Relative));
    };
    if common.as_os_str().is_empty() {
        return Err(InitError::path(path, PathProblem::Relative));
    }
    let mut result = PathBuf::new();
    for _ in from
        .ancestors()
        .take_while(|directory| *directory != common)
    {
        result.push("..");
    }
    if let Ok(tail) = path.strip_prefix(common)
        && !tail.as_os_str().is_empty()
    {
        result.push(tail);
    }
    if result.as_os_str().is_empty() {
        result.push(".");
    }
    Ok(relative(&result, Path::new("")))
}
