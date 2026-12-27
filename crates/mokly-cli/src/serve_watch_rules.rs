//! The real folders of the watch rules whose paths lead through a link.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use mokly_catalogue::config_types::ResolvedConfig;
use mokly_watch::plan::Plan;

use crate::serve_watch_files::Observers;

/// The real folder of each written rule folder behind a link in the repository.
pub(super) type RuleLinks = BTreeMap<PathBuf, PathBuf>;

/// Look up the folder of each watch rule of `config`. A link to a missing folder keeps the real
/// folder of `previous`, so that Serve sees when the folder is back.
pub(super) fn links(
    config: &ResolvedConfig,
    previous: &RuleLinks,
    files: &dyn Observers,
) -> RuleLinks {
    Plan::rule_folders(config)
        .into_iter()
        .filter_map(|folder| {
            let known = || previous.get(&folder).cloned();
            let real = real(&folder, files).or_else(known)?;
            Some((folder, real))
        })
        .filter(|(folder, real)| real != folder && real.starts_with(&config.repo_root))
        .collect()
}

/// The path of `folder` below its nearest ancestor that exists, or none when a link leads nowhere.
fn real(folder: &Path, files: &dyn Observers) -> Option<PathBuf> {
    let mut below = PathBuf::new();
    for ancestor in folder.ancestors() {
        if let Some(mut real) = files.identity(ancestor).ok()? {
            real.extend(&below);
            return Some(real);
        }
        if files.is_link(ancestor) {
            return None;
        }
        below = Path::new(ancestor.file_name()?).join(below);
    }
    None
}

#[cfg(test)]
#[path = "_tests_/serve_watch_rules_tests.rs"]
mod serve_watch_rules_tests;
