//! Root-local traversal and candidate validation over the source-tree trait.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use globset::GlobSet;
use mokly_model::canonical::compare_utf16;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::{FileKind, Node, SourceTree};

use crate::config::{relative, source_failure};
use crate::config_types::{ResolvedConfig, ResolvedRoot};
use crate::config_validation::invalid;
use crate::discovery::{Inventory, SourceFile, SourceKind};
use crate::discovery_folders::FolderRecords;
use crate::error::Result;
use crate::globs::denied_directory;

pub(crate) struct Walk<'a> {
    pub(crate) tree: &'a dyn SourceTree,
    pub(crate) config: &'a ResolvedConfig,
    pub(crate) root: &'a ResolvedRoot,
    pub(crate) index: usize,
    pub(crate) configured: usize,
    pub(crate) globs: GlobSet,
    pub(crate) output: Option<&'a Path>,
    pub(crate) not_searched: Vec<String>,
    pub(crate) candidates: &'a mut BTreeMap<PathBuf, Option<Node>>,
    pub(crate) owners: &'a mut BTreeMap<PathBuf, (String, usize)>,
    pub(crate) folders: &'a mut FolderRecords,
    pub(crate) inventory: &'a mut Inventory,
}

impl Walk<'_> {
    pub(crate) fn directory(&mut self, directory: &Path) -> Result<()> {
        enum Work {
            Directory(PathBuf),
            Child(PathBuf, FileKind),
        }
        let mut pending = vec![Work::Directory(directory.into())];
        while let Some(work) = pending.pop() {
            match work {
                Work::Child(path, FileKind::Directory) => {
                    let name = path
                        .file_name()
                        .and_then(|name| name.to_str())
                        .unwrap_or("");
                    let physical = self
                        .root
                        .identity
                        .join(path.strip_prefix(&self.root.directory).unwrap_or(&path));
                    if denied_directory(name)
                        || self.output == Some(path.as_path())
                        || self.output == Some(physical.as_path())
                    {
                        self.not_searched
                            .push(relative(&path, &self.config.repo_root));
                    } else {
                        pending.push(Work::Directory(path));
                    }
                }
                Work::Child(path, FileKind::File) => {
                    let name = path
                        .file_name()
                        .and_then(|name| name.to_str())
                        .unwrap_or("");
                    if self.selects_basename(name)
                        && self
                            .globs
                            .is_match(path.strip_prefix(&self.root.directory).unwrap_or(&path))
                    {
                        self.file(&path)?;
                    }
                }
                Work::Child(_, _) => {}
                Work::Directory(directory) => {
                    let suffix = directory
                        .strip_prefix(&self.root.directory)
                        .unwrap_or(&directory);
                    let scan_path = self.root.identity.join(suffix);
                    let mut children = match self.tree.children(&scan_path) {
                        Ok(children) => children,
                        Err(error) if error.is_vanished() => {
                            self.not_searched
                                .push(relative(&directory, &self.config.repo_root));
                            continue;
                        }
                        Err(error) => {
                            let display = relative(&directory, &self.config.repo_root);
                            return Err(source_failure(&display, &error));
                        }
                    };
                    children.sort_by(|a, b| compare_utf16(&a.name, &b.name));
                    if children
                        .iter()
                        .any(|child| child.name == "_folder.json" && child.kind == FileKind::File)
                    {
                        self.folder(&directory)?;
                    }
                    pending.extend(
                        children
                            .into_iter()
                            .rev()
                            .map(|child| Work::Child(directory.join(child.name), child.kind)),
                    );
                }
            }
        }
        Ok(())
    }

    pub(crate) fn project_file(&mut self, path: &Path) -> Result<Option<(PathBuf, bool)>> {
        let node = if let Some(node) = self.candidates.get(path) {
            node.clone()
        } else {
            let node = match self.tree.project(path) {
                Ok(node) => node,
                Err(error) if error.is_vanished() => None,
                Err(error) => {
                    return Err(source_failure(
                        &relative(path, &self.config.repo_root),
                        &error,
                    ));
                }
            };
            self.candidates.insert(path.into(), node.clone());
            node
        };
        let Some(node) =
            node.filter(|node| node.kind == FileKind::File && node.lexical_kind == FileKind::File)
        else {
            self.not_searched
                .push(relative(path, &self.config.repo_root));
            return Ok(None);
        };
        if !node.identity.starts_with(&self.config.repo_root) {
            let owner = match self.root.storybook_entry() {
                Some((main, entry)) => {
                    let (part, _) = self.config.configured_root(self.configured);
                    self.config
                        .part_setting(part, fixed!("storybook"))
                        .fixed(fixed!(" ("))
                        .input(main)
                        .fixed(fixed!(" stories["))
                        .input(entry)
                        .fixed(fixed!("])"))
                }
                None => self
                    .config
                    .root_setting(self.configured)
                    .fixed(fixed!(".files")),
            };
            return Err(invalid(
                MessageText::from(fixed!("file "))
                    .input(relative(path, &self.config.repo_root))
                    .fixed(fixed!(" resolves outside repoRoot; matched "))
                    .append(owner),
            ));
        }
        if let Some((first, owner)) = self.owners.get(&node.identity) {
            self.check_owner(first, *owner)?;
            self.inventory
                .sources
                .push(relative(path, &self.config.repo_root));
            return Ok(Some((node.identity, false)));
        }
        self.owners.insert(
            node.identity.clone(),
            (relative(path, &self.config.repo_root), self.configured),
        );
        Ok(Some((node.identity, true)))
    }

    /// Apply the file-kind rules before the root globs.
    pub(crate) fn selects_basename(&self, name: &str) -> bool {
        name != "_folder.json"
            && (!self.root.from_storybook_main()
                || SourceKind::from_path(name) == SourceKind::Stories)
    }

    /// Only effective roots of the same Storybook root may share a path.
    pub(crate) fn check_owner(&self, first: &str, owner: usize) -> Result<()> {
        if owner == self.configured && self.root.from_storybook_main() {
            return Ok(());
        }
        Err(invalid(
            MessageText::from(fixed!("file "))
                .input(first)
                .fixed(fixed!(" is matched by "))
                .append(self.config.root_setting(owner))
                .fixed(fixed!(" and "))
                .append(self.config.root_setting(self.configured)),
        ))
    }

    fn file(&mut self, path: &Path) -> Result<()> {
        let Some((identity, true)) = self.project_file(path)? else {
            return Ok(());
        };
        let relative_path = relative(path, &self.config.repo_root);
        self.inventory.files.push(SourceFile {
            path: relative_path.clone(),
            absolute: path.into(),
            identity: relative(&identity, &self.config.repo_root),
            root_index: self.index,
            kind: SourceKind::from_path(&relative_path),
            excluded: false,
        });
        Ok(())
    }
}
