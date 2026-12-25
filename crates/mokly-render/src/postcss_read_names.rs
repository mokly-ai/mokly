//! Name the file of each read witness on its side.

use std::path::Path;

use mokly_catalogue::config::{normalize, relative};
use mokly_source_interface::read_evidence::{FileIdentity, ReadBaseline};
use mokly_source_interface::tree::SourceTree;

use crate::side::SideInputs;
use crate::source_paths;

/// Resolve authored aliases before a plain `node_modules` name selects the primary install.
pub(crate) fn private_alias(path: &Path, side: &SideInputs) -> Option<String> {
    let name = path
        .strip_prefix(&side.source_root)
        .ok()?
        .to_string_lossy()
        .replace('\\', "/");
    source_paths::logical_source(&side.dependency_aliases, &name)
}

/// The private name of a repository file that the base read through an installed workspace
/// link. The file belongs to the repository of the installation, not to the extracted base.
pub(crate) fn linked_source(side: &SideInputs, baseline: &ReadBaseline) -> Option<String> {
    let file = baseline.identity()?.canonical.as_deref()?;
    if logical(&file.to_string_lossy(), side).is_some() {
        return None;
    }
    source_paths::linked_name(&side.repository_roots, file)
}

pub(crate) fn mapped_read(
    tree: &dyn SourceTree,
    root: &Path,
    side: &SideInputs,
    name: &str,
    baseline: &ReadBaseline,
) -> bool {
    if let Some(canonical) = baseline
        .identity()
        .and_then(|identity| identity.canonical.as_ref())
    {
        return logical(&canonical.to_string_lossy(), side).is_some();
    }
    match tree.project(&root.join(name)) {
        Ok(Some(node)) => {
            node.identity.starts_with(root) || side.logical_dependency(&node.identity).is_some()
        }
        _ => true,
    }
}

pub(crate) fn file_identity(
    identity: &mokly_sidecar::postcss_evidence::FileIdentity,
) -> FileIdentity {
    FileIdentity {
        object: identity.object.clone(),
        canonical: identity
            .canonical
            .as_ref()
            .map(|name| normalize(Path::new(name))),
    }
}

pub(crate) fn logical(file: &str, side: &SideInputs) -> Option<String> {
    let path = normalize(Path::new(file));
    side.logical_dependency(&path).or_else(|| {
        path.starts_with(&side.source_root)
            .then(|| relative(&path, &side.source_root))
    })
}
