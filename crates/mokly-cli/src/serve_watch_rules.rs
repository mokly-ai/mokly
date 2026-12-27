//! The real folders of the watch rules whose paths lead through a link.

use std::collections::BTreeMap;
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
        .filter_map(|folder| Some((folder.clone(), real(&folder, files, LINKS)?)))
        .filter(|(folder, real)| real != folder && real.starts_with(&config.repo_root))
        .collect()
}

/// The path of `folder` below its nearest ancestor that exists, through each link on the way.
fn real(folder: &Path, files: &dyn Observers, links: usize) -> Option<PathBuf> {
    let mut below = PathBuf::new();
    for ancestor in folder.ancestors() {
        if let Some(mut real) = files.identity(ancestor).ok()? {
            real.extend(&below);
            return Some(real);
        }
        if let Some(target) = files.link(ancestor) {
            let parent = files.identity(ancestor.parent()?).ok()??;
            let next = normalize(&parent.join(target).join(below));
            return real(&next, files, links.checked_sub(1)?);
        }
        below = Path::new(ancestor.file_name()?).join(below);
    }
    None
}

#[cfg(test)]
#[path = "_tests_/serve_watch_rules_tests.rs"]
mod serve_watch_rules_tests;
