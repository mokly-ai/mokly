//! Project one Storybook stories entry into a Mokly discovery root.

use std::path::{Path, PathBuf};

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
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
) -> Result<(), MessageText> {
    let (directory, identity) = project(tree, root, &entry.directory)?;
    let patterns = vec![entry.files.clone()];
    if let Err(reason) = globs::compile(&patterns, GlobSyntax::Storybook) {
        return Err(reason.text());
    }
    effective.input.files = Some(patterns);
    effective.directory = directory;
    effective.identity = identity;
    Ok(())
}

fn project(
    tree: &dyn SourceTree,
    root: &Path,
    entry: &str,
) -> Result<(PathBuf, PathBuf), MessageText> {
    let directory = normalize(&root.join(entry));
    if invalid_path_text(entry) {
        return Err(MessageText::from(fixed!("invalid directory \""))
            .escaped_input(entry, Escape::Debug)
            .fixed(fixed!("\"")));
    }
    if !directory.starts_with(root) {
        return Err(MessageText::from(fixed!("directory \""))
            .escaped_input(entry, Escape::Debug)
            .fixed(fixed!("\" is outside repoRoot")));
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
            Err(error) => {
                return Err(MessageText::from(fixed!("directory "))
                    .input(&display)
                    .fixed(fixed!(": "))
                    .input(error.code()));
            }
        };
        if node.kind == FileKind::Symlink {
            return Err(MessageText::from(fixed!("directory "))
                .input(&display)
                .fixed(fixed!(" uses the symbolic link "))
                .input(relative(prefix, root))
                .fixed(fixed!("; name the target path instead")));
        }
        if !node.identity.starts_with(root) {
            return Err(MessageText::from(fixed!("directory "))
                .input(&display)
                .fixed(fixed!(" is outside repoRoot")));
        }
        let identity = match directory.strip_prefix(prefix) {
            Ok(suffix) if !suffix.as_os_str().is_empty() => node.identity.join(suffix),
            _ => node.identity,
        };
        return Ok((directory, identity));
    }
    Ok((directory.clone(), directory))
}
