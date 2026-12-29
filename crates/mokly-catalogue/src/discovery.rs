//! One root walk per pass, with explicit ownership and protected source membership.

use std::collections::{BTreeMap, BTreeSet};
use std::mem;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use mokly_model::canonical::compare_utf16;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::SourceTree;

use crate::config::{normalize, relative, source_failure};
use crate::config_types::ResolvedConfig;
use crate::config_validation::invalid;
use crate::discovery_folders::FolderRecords;
use crate::discovery_non_native::validate_paths;
use crate::discovery_walk::Walk;
use crate::error::Result;
use crate::folder_input::FolderInput;
use crate::globs;
use crate::storybook_roots::display_folder;

/// Source file classification, independent of JavaScript evaluation.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
pub enum SourceKind {
    /// HTML screen fragment.
    Screen,
    /// HTML component fragment.
    Component,
    /// Complete authored page.
    Page,
    /// YAML journey definition.
    UseCase,
    /// Markdown document.
    Document,
    /// Storybook stories inventory.
    Stories,
    /// Every other root-glob match is an entry module.
    Module,
}

impl SourceKind {
    /// Classify a matched file using only its complete suffix.
    pub fn from_path(path: &str) -> Self {
        for (suffix, kind) in [
            (".screen.html", Self::Screen),
            (".component.html", Self::Component),
            (".page.html", Self::Page),
            (".use-case.yaml", Self::UseCase),
            (".md", Self::Document),
        ] {
            if path.ends_with(suffix) {
                return kind;
            }
        }
        if [".stories.ts", ".stories.tsx", ".stories.js", ".stories.jsx"]
            .iter()
            .any(|suffix| path.ends_with(suffix))
        {
            Self::Stories
        } else {
            Self::Module
        }
    }
}

/// One discovered file with exactly one root owner.
#[derive(Clone, Debug)]
pub struct SourceFile {
    /// Repository-relative lexical path.
    pub path: String,
    /// Read path in the private source tree.
    pub absolute: PathBuf,
    /// Repository-relative physical identity, protecting root aliases.
    pub identity: String,
    /// Effective root index after Storybook expansion.
    pub root_index: usize,
    /// Entry parser or sidecar classification.
    pub kind: SourceKind,
    /// Folder exclusion affects collection, but never source protection.
    pub excluded: bool,
}

/// Resolved inventory, reused by every later stage of one pass.
#[derive(Clone, Debug, Default)]
pub struct Inventory {
    /// Sorted root-glob matches, including excluded files.
    pub files: Vec<SourceFile>,
    /// Sorted private source paths and realpath aliases.
    pub sources: Vec<String>,
    /// The repository paths of each source that a render graph listed by its logical name in a
    /// dependency root, by that name. Discovery lists no such source.
    pub dependency_files: BTreeMap<String, BTreeSet<String>>,
    pub(crate) folders: Vec<FolderInput>,
}

/// Root discovery boundary, consumed through `dyn Discovery`.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = DiscoveryMock))]
pub trait Discovery: Send + Sync {
    /// Walk each root once. Optional output is pruned only as a directory below a root.
    fn discover(&self, config: &ResolvedConfig, output: Option<&Path>) -> Result<Inventory>;
}

/// Source-tree backed root walker.
pub struct Discoverer {
    /// Working tree or Git-tree reader.
    pub tree: Arc<dyn SourceTree>,
}

impl Discovery for Discoverer {
    #[tracing::instrument(name = "catalogue.discover", skip_all, err)]
    fn discover(&self, config: &ResolvedConfig, output: Option<&Path>) -> Result<Inventory> {
        let output = match output {
            Some(path) => match self.tree.project(path) {
                Ok(Some(node)) => Some(node.identity),
                Ok(None) => Some(normalize(path)),
                Err(error) if error.is_vanished() => Some(normalize(path)),
                Err(error) => {
                    return Err(source_failure(&relative(path, &config.repo_root), &error));
                }
            },
            None => None,
        };
        let mut inventory = Inventory {
            files: Vec::new(),
            sources: Vec::new(),
            dependency_files: BTreeMap::new(),
            folders: Vec::new(),
        };
        let mut owners = BTreeMap::new();
        let mut non_native_files = BTreeMap::new();
        let mut candidates = BTreeMap::new();
        let mut folders = FolderRecords::default();
        let mut root_start = 0;
        let mut file_start = 0;
        let mut non_native_start = 0;
        let mut not_searched = Vec::new();
        for (index, root) in config.roots.iter().enumerate() {
            let configured = root.configured_index(index);
            if root.pending_storybook() {
                let folder = config.storybook_folder(config.part_index_for_root(index));
                return Err(invalid(
                    MessageText::new()
                        .input(display_folder(&folder))
                        .fixed(fixed!("/main.* has not been loaded")),
                ));
            }
            let (globs, patterns) = match globs::for_root_with_globs(root) {
                Ok(globs) => globs,
                Err(reason) => {
                    return Err(invalid(
                        config
                            .root_setting(configured)
                            .fixed(fixed!(".files: "))
                            .append(reason.text()),
                    ));
                }
            };
            let mut walk = Walk {
                tree: self.tree.as_ref(),
                config,
                root,
                index,
                configured,
                globs,
                output: output.as_deref(),
                not_searched: Vec::new(),
                owners: &mut owners,
                folders: &mut folders,
                candidates: &mut candidates,
                inventory: &mut inventory,
            };
            walk.directory(&root.directory)?;
            walk.non_native_files(&patterns, &mut non_native_files)?;
            not_searched.extend(walk.not_searched);
            if config
                .roots
                .get(index + 1)
                .is_some_and(|next| next.configured_index(index + 1) == configured)
            {
                continue;
            }
            let files = &mut inventory.files[file_start..];
            mem::take(&mut folders).finish(
                &config.roots,
                root_start..=index,
                files,
                &mut inventory.folders,
            )?;
            if non_native_files.len() == non_native_start
                && !files.iter().any(|file| !file.excluded)
            {
                not_searched.sort_by(|a, b| compare_utf16(a, b));
                not_searched.dedup();
                let directory = if root.from_storybook_main() {
                    let folder = config.storybook_folder(config.part_index_for_root(index));
                    display_folder(&folder).to_owned()
                } else {
                    root.input.dir.clone()
                };
                let mut message =
                    MessageText::from(fixed!("root matches no file: ")).input(directory);
                for (position, path) in not_searched.iter().enumerate() {
                    message.push_fixed(if position == 0 {
                        fixed!("; not searched: ")
                    } else {
                        fixed!(", ")
                    });
                    message.push_input(path);
                }
                return Err(invalid(message));
            }
            root_start = index + 1;
            file_start = inventory.files.len();
            non_native_start = non_native_files.len();
            not_searched.clear();
        }
        inventory
            .files
            .sort_by(|a, b| compare_utf16(&a.path, &b.path));
        validate_paths(
            inventory
                .files
                .iter()
                .map(|file| file.path.as_str())
                .chain(non_native_files.values().map(|(path, _)| path.as_str())),
        )?;
        inventory.sources.extend(
            inventory
                .files
                .iter()
                .flat_map(|file| [file.path.clone(), file.identity.clone()]),
        );
        inventory.sources.sort_by(|a, b| compare_utf16(a, b));
        inventory.sources.dedup();
        Ok(inventory)
    }
}

#[cfg(test)]
#[path = "_tests_/discovery_tests.rs"]
mod discovery_tests;

#[cfg(test)]
#[path = "_tests_/discovery_storybook_tests.rs"]
mod discovery_storybook_tests;
