//! The match, order and cap rules that pick Mokly configurations from a tree.

use mkc_domain::validation;
use mkc_github_interface::repositories::Tree;

use super::views::ConfigPaths;

/// The configuration file name that the Mokly CLI searches for.
const CONFIG_NAME: &str = "mokly.config.json";
/// A directory segment whose configurations belong to installed packages.
const DEPENDENCIES: &str = "node_modules";
/// The most paths that one answer holds.
const LIMIT: usize = 20;

/// Pick the configurations of one tree read, fewest segments first, then in
/// byte order. The answer is incomplete when GitHub truncated the tree or the
/// cap left out a configuration.
pub(super) fn detect(tree: Tree) -> ConfigPaths {
    let mut paths: Vec<String> = tree
        .paths
        .into_iter()
        .filter(|path| configuration(path))
        .collect();
    paths.sort_by(|left, right| {
        segments(left)
            .cmp(&segments(right))
            .then_with(|| left.cmp(right))
    });
    let complete = !tree.truncated && paths.len() <= LIMIT;
    paths.truncate(LIMIT);
    ConfigPaths { paths, complete }
}

/// Whether a blob path is a Mokly configuration that a project can use.
fn configuration(path: &str) -> bool {
    path.rsplit('/').next() == Some(CONFIG_NAME)
        && validation::config_path(path)
        && !path.split('/').any(|segment| segment == DEPENDENCIES)
}

fn segments(path: &str) -> usize {
    path.split('/').count()
}
