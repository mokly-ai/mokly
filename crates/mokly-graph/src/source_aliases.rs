//! Name the files behind listed links, whichever producer lists them.

use std::collections::BTreeSet;
use std::path::Path;

use mokly_catalogue::config::relative;
use mokly_source_interface::tree::{FileKind, SourceTree};

/// The in-repository files that listed sources resolve to under another name.
pub(crate) fn source_aliases(
    tree: &dyn SourceTree,
    repo_root: &Path,
    sources: &[String],
) -> BTreeSet<String> {
    let mut aliases: BTreeSet<_> = sources
        .iter()
        .filter_map(|path| tree.project(&repo_root.join(path)).ok().flatten())
        .filter(|node| node.kind == FileKind::File && node.identity.starts_with(repo_root))
        .map(|node| relative(&node.identity, repo_root))
        .collect();
    for path in sources {
        aliases.remove(path);
    }
    aliases
}
