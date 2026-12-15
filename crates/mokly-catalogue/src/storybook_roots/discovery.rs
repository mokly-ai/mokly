//! Project one Storybook stories entry into a Mokly discovery root.

use std::path::{Path, PathBuf};

use mokly_model::storybook::StorybookEntry;
use mokly_source_interface::tree::{FileKind, SourceTree};

use crate::config::{invalid_path_text, normalize, relative};
use crate::config_types::ResolvedRoot;
use crate::globs::{self, GlobSyntax};

pub(super) fn apply(
    effective: &mut ResolvedRoot,
    tree: &dyn SourceTree,
    root: &Path,
    entry: &StorybookEntry,
) -> Result<(), String> {
    let (directory, identity) = project(tree, root, &entry.directory)?;
    let patterns = vec![entry.files.clone()];
    if let Err(reason) = globs::compile(&patterns, GlobSyntax::Storybook) {
        return Err(reason.to_string());
    }
    effective.input.files = Some(patterns);
    effective.directory = directory;
    effective.identity = identity;
    Ok(())
}

fn project(tree: &dyn SourceTree, root: &Path, entry: &str) -> Result<(PathBuf, PathBuf), String> {
    let directory = normalize(&root.join(entry));
    if invalid_path_text(entry) {
        return Err(format!("invalid directory {entry:?}"));
    }
    if !directory.starts_with(root) {
        return Err(format!("directory {entry:?} is outside repoRoot"));
    }
    let display = relative(&directory, root);
    for prefix in directory
        .ancestors()
        .take_while(|path| path.starts_with(root))
    {
        let node = match tree.project(prefix) {
            Ok(Some(node)) => node,
            Ok(None) => continue,
            Err(error) if error.is_vanished() => continue,
            Err(error) => return Err(format!("directory {display}: {}", error.code())),
        };
        if node.kind == FileKind::Symlink {
            let link = relative(prefix, root);
            return Err(format!(
                "directory {display} uses the symbolic link {link}; name the target path instead"
            ));
        }
        if !node.identity.starts_with(root) {
            return Err(format!("directory {display} is outside repoRoot"));
        }
        let identity = match directory.strip_prefix(prefix) {
            Ok(suffix) if !suffix.as_os_str().is_empty() => node.identity.join(suffix),
            _ => node.identity,
        };
        return Ok((directory, identity));
    }
    Ok((directory.clone(), directory))
}
