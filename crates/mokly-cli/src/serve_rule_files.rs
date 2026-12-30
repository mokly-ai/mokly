//! The files of `rebuild` rules that Mokly owned before a preparation.

use std::collections::BTreeSet;

use mokly_cli::serve::PreparedServe;
use mokly_graph::watch_rules;
use mokly_source_interface::tree::SourceTree;

/// Whether a source of the `old` catalogue that `prepared` no longer has matches a `rebuild` rule.
/// The Vite setup must then take it as an input.
pub(super) fn frees_rule_file(
    old: &[String],
    prepared: &PreparedServe,
    tree: &dyn SourceTree,
) -> bool {
    let current = &prepared.generation.catalogue().model.sources;
    let current_names: BTreeSet<_> = current.iter().collect();
    let former: BTreeSet<_> = old
        .iter()
        .filter(|name| !current_names.contains(name))
        .collect();
    !former.is_empty()
        && watch_rules::rebuild_files(&prepared.config, tree, current)
            .iter()
            .any(|name| former.contains(name))
}
