//! The real folders of the watch rules whose paths lead through a link.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_watch::plan::Plan;

use crate::serve_watch_files::Observers;
use crate::serve_watch_ways::route;

/// The real folder of each written rule folder behind a link in the repository.
pub(super) type RuleLinks = BTreeMap<PathBuf, PathBuf>;

/// Look up the folder of each watch rule of `config`. A link can lead to a folder that does not
/// exist yet, and Serve then sees when the folder appears.
pub(super) fn links(config: &ResolvedConfig, files: &dyn Observers) -> RuleLinks {
    Plan::rule_folders(config)
        .into_iter()
        .filter_map(|folder| Some((folder.clone(), real(&folder, files)?)))
        .filter(|(folder, real)| real != folder && real.starts_with(&config.repo_root))
        .collect()
}

/// The place that `folder` leads to, through each link on the way.
fn real(folder: &Path, files: &dyn Observers) -> Option<PathBuf> {
    match files.identity(folder).ok()? {
        Some(real) => Some(real),
        None => Some(route(folder, files)?.end),
    }
}

#[cfg(test)]
#[path = "_tests_/serve_watch_rules_tests.rs"]
mod serve_watch_rules_tests;
