//! The real folders of the watch rules whose paths lead through a link.

use std::collections::BTreeMap;
use std::ffi::OsString;
use std::path::{Path, PathBuf};

use mokly_catalogue::config::normalize;
use mokly_catalogue::config_types::ResolvedConfig;
use mokly_watch::plan::Plan;

use crate::serve_watch_files::Observers;

/// The real folder of each written rule folder behind a link in the repository.
pub(super) type RuleLinks = BTreeMap<PathBuf, PathBuf>;

/// How many links that lead nowhere yet one lookup follows. A circle of links has no end.
const LINKS: usize = 40;

/// Look up the folder of each watch rule of `config`. A link can lead to a folder that does not
/// exist yet, and Serve then sees when the folder appears.
pub(super) fn links(config: &ResolvedConfig, files: &dyn Observers) -> RuleLinks {
    Plan::rule_folders(config)
        .into_iter()
        .filter_map(|folder| Some((folder.clone(), real(&folder, files)?)))
        .filter(|(folder, real)| real != folder && real.starts_with(&config.repo_root))
        .collect()
}

/// The place that `folder` leads to, through each link on the way. A `..` leaves the folder that
/// a link before it reached. Below the last entry that exists, each name stays as it is written.
fn real(folder: &Path, files: &dyn Observers) -> Option<PathBuf> {
    if let Some(real) = files.identity(folder).ok()? {
        return Some(real);
    }
    let mut real = PathBuf::new();
    let mut pending = names(folder);
    let mut links = 0;
    while let Some(name) = pending.pop() {
        if name == ".." {
            real.pop();
            continue;
        }
        let next = real.join(name);
        if !next.has_root() {
            // The drive of a Windows path.
            real = next;
        } else if let Some(identity) = files.identity(&next).ok()? {
            real = identity;
        } else if let Some(target) = files.link(&next) {
            links += 1;
            if links > LINKS {
                return None;
            }
            let way = real.join(target);
            // Windows takes a name and the `..` after it out of a target before it follows a link.
            pending.extend(names(&if cfg!(windows) { normalize(&way) } else { way }));
            real = PathBuf::new();
        } else {
            real = next;
        }
    }
    Some(real)
}

/// The names of `path`, the last one first.
fn names(path: &Path) -> Vec<OsString> {
    let names = path.components().rev();
    names.map(|name| name.as_os_str().to_owned()).collect()
}

#[cfg(test)]
#[path = "_tests_/serve_watch_rules_tests.rs"]
mod serve_watch_rules_tests;
