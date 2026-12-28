//! Identify static output guidance and authenticate checkout reservation exclusions.

use std::collections::{BTreeMap, BTreeSet};
use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::Path;

use mokly_model::output::ownership::Ownership;
use mokly_model::output::validation::{FILE_LIMIT, MARKER};

/// Output guidance and reservation authentication for the checkout check.
/// Unreadable or invalid owners never exclude reservation paths from status.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = OutputHintsMock))]
pub trait OutputHints: Send + Sync {
    /// Identify output directories above the paths that the terminal will list.
    fn directories(&self, root: &Path, paths: &[String]) -> Vec<String>;
    /// Return only authenticated Mokly reservation namespaces found in status paths, and
    /// the owner files of the private directories that become one.
    fn reservations(&self, root: &Path, paths: &[String]) -> Vec<String>;
}

const NAMESPACE: &str = ".mokly-export-reservations";

/// Whether a directory name is that of a reservation namespace, or of the private
/// directory that becomes one.
pub(crate) fn reservation_name(name: &str) -> bool {
    name == NAMESPACE || private_name(name)
}

/// The private directory of a build has the id of its process and a number.
fn private_name(name: &str) -> bool {
    let digits = |text: &str| !text.is_empty() && text.bytes().all(|byte| byte.is_ascii_digit());
    name.strip_prefix(NAMESPACE)
        .and_then(|rest| rest.strip_prefix('-')?.split_once('-'))
        .is_some_and(|(process, number)| digits(process) && digits(number))
}

/// Read bounded regular markers for output guidance and reservation authentication.
pub struct SystemOutputHints;

impl OutputHints for SystemOutputHints {
    fn reservations(&self, root: &Path, paths: &[String]) -> Vec<String> {
        let mut checked = BTreeMap::new();
        for path in paths {
            let parts: Vec<_> = path.split('/').collect();
            for (index, segment) in parts.iter().enumerate() {
                if !reservation_name(segment) {
                    continue;
                }
                let directory = parts[..=index].join("/");
                if private_name(segment) {
                    if parts[index + 1..] == [".owner"] {
                        checked.insert(path.clone(), private_owner(&root.join(directory)));
                    }
                    continue;
                }
                checked
                    .entry(directory.clone())
                    .or_insert_with(|| reservation(&root.join(directory)));
            }
        }
        checked
            .into_iter()
            .filter_map(|(path, owned)| owned.then_some(path))
            .collect()
    }

    fn directories(&self, root: &Path, paths: &[String]) -> Vec<String> {
        let mut checked = BTreeMap::new();
        let mut directories = BTreeSet::from(["mokly-static".to_owned()]);
        for path in paths.iter().take(20) {
            for (index, _) in path.match_indices('/') {
                let directory = &path[..index];
                if *checked
                    .entry(directory.to_owned())
                    .or_insert_with(|| owned(&root.join(directory)))
                {
                    directories.insert(directory.to_owned());
                }
            }
        }
        directories.into_iter().collect()
    }
}

fn owned(directory: &Path) -> bool {
    let path = directory.join(MARKER);
    let Ok(metadata) = fs::symlink_metadata(&path) else {
        return false;
    };
    if !metadata.is_file() || metadata.len() > FILE_LIMIT as u64 {
        return false;
    }
    let Ok(file) = File::open(path) else {
        return false;
    };
    let mut bytes = Vec::new();
    file.take(FILE_LIMIT as u64 + 1)
        .read_to_end(&mut bytes)
        .is_ok()
        && Ownership::parse(&bytes).is_ok()
}

/// A build that still runs can move its private directory into place after Git listed it.
fn private_owner(directory: &Path) -> bool {
    let owner = fs::symlink_metadata(directory.join(".owner"));
    reservation(directory) || owner.is_err_and(|error| error.kind() == ErrorKind::NotFound)
}

fn reservation(directory: &Path) -> bool {
    const OWNER: &[u8] = b"mokly-export-reservations-v1\n";
    let Ok(metadata) = fs::symlink_metadata(directory) else {
        return false;
    };
    if !metadata.is_dir() {
        return false;
    }
    let path = directory.join(".owner");
    let Ok(metadata) = fs::symlink_metadata(&path) else {
        return false;
    };
    if !metadata.is_file() || metadata.len() != OWNER.len() as u64 {
        return false;
    }
    let Ok(file) = File::open(path) else {
        return false;
    };
    let mut bytes = Vec::new();
    file.take(OWNER.len() as u64 + 1)
        .read_to_end(&mut bytes)
        .is_ok()
        && bytes == OWNER
}
