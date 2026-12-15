//! The public paths of the split: the files that a glob of the public path list
//! matches. Every other file is private.

use std::collections::BTreeSet;
use std::path::PathBuf;

use crate::command::CommandSpec;
use crate::error::Result;

use super::environment::{Environment, text};

/// The committed list of the public paths, one glob a line in the glob form of
/// git pathspecs. A blank line and a line that starts with `#` name no path.
pub const PUBLIC_PATHS: &str = "scripts/split/public-paths.txt";

/// The tracked and non-ignored untracked files that a glob of the public path
/// list matches, as Git matches `:(glob)` pathspecs.
pub fn public_files(environment: &dyn Environment) -> Result<BTreeSet<PathBuf>> {
    let list = text(environment, PUBLIC_PATHS)?;
    let pathspecs: Vec<String> = list
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .map(|glob| format!(":(glob){glob}"))
        .collect();
    if pathspecs.is_empty() {
        return Ok(BTreeSet::new());
    }
    let output = environment.output(
        &CommandSpec::new("git")
            .args([
                "ls-files",
                "--cached",
                "--others",
                "--exclude-standard",
                "-z",
                "--",
            ])
            .args(pathspecs),
    )?;
    Ok(output
        .split('\0')
        .filter(|path| !path.is_empty())
        .map(PathBuf::from)
        .collect())
}

#[cfg(test)]
#[path = "_tests_/split_tests.rs"]
mod split_tests;
