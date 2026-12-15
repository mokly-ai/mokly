//! The owner part of a stylesheet delivery root that the parts link: a configured
//! or declared stylesheet, a renderer module, or a preview file.

use std::cmp::Reverse;
use std::collections::BTreeSet;
use std::path::{Path, is_separator};

use crate::config::relative;
use crate::config_types::ResolvedConfig;

impl ResolvedConfig {
    /// The owner part of the file at the repository path `path`, which the parts in
    /// `linking` link. One linking part owns the file. Among several linking parts,
    /// the part with the deepest root that holds the file owns it, then the part
    /// with the deepest setup folder that holds it, then the first linking part.
    /// When linking parts tie at a step, the first of them in configuration order
    /// owns the file. A file that no part links has no owner part.
    pub fn owner_part(&self, path: &str, linking: &BTreeSet<usize>) -> Option<usize> {
        let first = *linking.first()?;
        if linking.len() == 1 {
            return Some(first);
        }
        let file = Path::new(path);
        let roots = self.roots.iter().enumerate().map(|(index, root)| {
            (
                self.part_index_for_root(index),
                relative(&root.directory, &self.repo_root),
            )
        });
        let setups = linking.iter().map(|&part| (part, self.setup_folder(part)));
        deepest(file, linking, roots)
            .or_else(|| deepest(file, linking, setups))
            .or(Some(first))
    }

    /// The setup folder of a part as a repository path: the parent of its Storybook
    /// folder, or its base folder when it has no Storybook folder. The default
    /// Storybook folder lies in the base folder, so its parent is the base folder
    /// also when it does not exist.
    pub fn setup_folder(&self, part: usize) -> String {
        let folder = self.storybook_folder(part);
        Path::new(&folder)
            .parent()
            .map(|parent| {
                parent
                    .to_string_lossy()
                    .split(is_separator)
                    .collect::<Vec<_>>()
                    .join("/")
            })
            .unwrap_or_default()
    }
}

/// The linking part of the deepest folder that holds `file`, the first part in
/// configuration order on a tie, or none when no folder of a linking part holds it.
fn deepest(
    file: &Path,
    linking: &BTreeSet<usize>,
    folders: impl Iterator<Item = (usize, String)>,
) -> Option<usize> {
    folders
        .filter(|(part, folder)| linking.contains(part) && file.starts_with(folder))
        .map(|(part, folder)| (Path::new(&folder).components().count(), part))
        .max_by_key(|&(depth, part)| (depth, Reverse(part)))
        .map(|(_, part)| part)
}

#[cfg(test)]
#[path = "_tests_/config_owner_tests.rs"]
mod config_owner_tests;
