//! Repository-relative package roots in Node lookup order and the install
//! folder candidates that they select.

use std::path::Path;

/// Repository-relative directories, nearest first and repository root last.
pub fn directories(configuration_directory: &str) -> Vec<String> {
    Path::new(configuration_directory)
        .ancestors()
        .map(|path| path.to_string_lossy().replace('\\', "/"))
        .map(|path| if path == "." { String::new() } else { path })
        .fold(Vec::new(), |mut roots, path| {
            if !roots.contains(&path) {
                roots.push(path);
            }
            roots
        })
}

/// Repository-relative package roots of one side: the configuration ancestors in Node's
/// order, then each configured root that no ancestor already names. Head and base
/// sides use this one rule, so equal configurations select equal roots.
pub fn package_roots(
    configuration_directory: &str,
    configured: impl IntoIterator<Item = String>,
) -> Vec<String> {
    let mut roots = directories(configuration_directory);
    for root in configured {
        if !roots.contains(&root) {
            roots.push(root);
        }
    }
    roots
}

/// The install folder candidates of the package roots: the repository root,
/// then each package root and its ancestors, nearest first, without repeats.
/// Each candidate that tracks a lockfile is one install root.
pub fn install_directories(package_roots: &[String]) -> Vec<String> {
    let mut candidates = vec![String::new()];
    for root in package_roots {
        for directory in directories(root) {
            if !candidates.contains(&directory) {
                candidates.push(directory);
            }
        }
    }
    candidates
}

#[cfg(test)]
#[path = "_tests_/folders_tests.rs"]
mod folders_tests;
