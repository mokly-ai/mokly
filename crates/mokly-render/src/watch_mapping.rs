//! Captured logical inputs become exact physical watch paths on the selected side.

use std::path::{Path, PathBuf};

use mokly_css::watch_inputs::WatchInputs;
use mokly_source_interface::error::Result;
use mokly_source_interface::tree::SourceTree;

use crate::side::SideInputs;
use crate::source_paths::INSTALLED_INPUT_PREFIX;
use crate::watch_candidate::optional;

/// The lexical, physical, and canonical watch paths of each logical name.
pub(crate) fn inputs<'n>(
    logical: impl IntoIterator<Item = &'n String>,
    root: &Path,
    side: &SideInputs,
    sources: &dyn SourceTree,
) -> Result<WatchInputs> {
    let mut inputs = WatchInputs::default();
    for name in logical {
        let name = name.strip_prefix(INSTALLED_INPUT_PREFIX).unwrap_or(name);
        if name == "node_modules/.mokly-roots" {
            continue;
        }
        for candidate in side.watch_candidates(name, sources, root)? {
            let dependency_root = match candidate.dependency_root {
                Some(dependency_root) => canonical_candidate(sources, &dependency_root)?,
                None => None,
            };
            insert(
                &mut inputs,
                root,
                &candidate.path,
                dependency_root.as_deref(),
            );
            if let Some(canonical) = canonical_candidate(sources, &candidate.path)? {
                insert(&mut inputs, root, &canonical, dependency_root.as_deref());
            }
        }
    }
    Ok(inputs)
}

fn canonical_candidate(sources: &dyn SourceTree, path: &Path) -> Result<Option<PathBuf>> {
    for ancestor in path.ancestors() {
        if let Some(Some(node)) = optional(sources.project(ancestor))? {
            let relative = path.strip_prefix(ancestor).unwrap_or(path);
            return Ok(Some(if relative.as_os_str().is_empty() {
                node.identity
            } else {
                node.identity.join(relative)
            }));
        }
    }
    Ok(None)
}

fn insert(inputs: &mut WatchInputs, root: &Path, path: &Path, dependency_root: Option<&Path>) {
    if !path.starts_with(root)
        && !dependency_root.is_some_and(|dependency_root| path.starts_with(dependency_root))
    {
        return;
    }
    let name = path
        .strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");
    inputs.files.insert(name.clone());
    if let Some(dependency_root) = dependency_root {
        inputs.dependency_roots.insert(name, dependency_root.into());
    }
}
