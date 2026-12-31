//! Expand Storybook-owned roots before discovery on either source tree.

use std::collections::btree_map::Entry;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_source_interface::tree::SourceTree;

use crate::config_types::{ResolvedConfig, ResolvedRoot};
use crate::config_validation::invalid;
use crate::discovery::{SourceFile, SourceKind};
use crate::error::Result;

mod discovery;
mod inputs;
pub use self::inputs::StorybookInputs;
pub use mokly_model::storybook::StorybookEntry;

/// The provenance of a root that the main file of the Storybook folder of its part
/// reads or selects: the index of its configured root, the main file, and the entry
/// of that file's `stories` that gives an expanded root.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct ResolvedStorybook {
    configured_index: Option<usize>,
    main: Option<Arc<MainFile>>,
    entry: Option<usize>,
}

#[derive(Debug, PartialEq)]
struct MainFile {
    path: String,
    entries: Arc<Vec<StorybookEntry>>,
    inputs: StorybookInputs,
    dependency_directories: Vec<String>,
}

impl ResolvedRoot {
    /// Whether this root comes from an entry of the main file's stories array.
    pub fn from_storybook_main(&self) -> bool {
        self.storybook.entry.is_some()
    }

    /// Whether this root still needs its main file evaluated.
    pub fn pending_storybook(&self) -> bool {
        self.input.dir.is_empty() && !self.from_storybook_main()
    }

    /// Index of the configured root that owns this effective root.
    pub(crate) fn configured_index(&self, effective_index: usize) -> usize {
        self.storybook.configured_index.unwrap_or(effective_index)
    }

    /// The path of the main file whose entries select this root or name its stories.
    pub fn storybook_main(&self) -> Option<&str> {
        let main = self.storybook.main.as_ref()?;
        (!main.entries.is_empty()).then_some(&main.path)
    }

    /// Main file path and authored stories index of an expanded root.
    pub(crate) fn storybook_entry(&self) -> Option<(&str, usize)> {
        Some((&self.storybook.main.as_ref()?.path, self.storybook.entry?))
    }
}

impl ResolvedConfig {
    /// Whether a Storybook folder needs to be read for discovery or story titles.
    pub fn needs_storybook(&self) -> bool {
        (0..self.roots.len()).any(|index| self.reads_storybook(index))
    }

    /// Whether a root still needs the main file of the Storybook folder of its
    /// part: a root without `dir` for its directories, and each root of a part
    /// with `url` for the titles of its stories.
    fn reads_storybook(&self, index: usize) -> bool {
        let Some(root) = self.roots.get(index) else {
            return false;
        };
        root.pending_storybook()
            || root.storybook.main.is_none()
                && self
                    .storybook_url(self.part_index_for_root(index))
                    .is_some()
    }

    /// Give description the normalized stories entries used for published IDs.
    pub fn storybook_entries(
        &self,
        files: &[SourceFile],
    ) -> BTreeMap<String, Arc<Vec<StorybookEntry>>> {
        files
            .iter()
            .filter(|file| file.kind == SourceKind::Stories)
            .filter_map(|file| {
                let main = self.roots.get(file.root_index)?.storybook.main.as_ref()?;
                let folder = self.storybook_folder(self.part_index_for_root(file.root_index));
                Some((folder, main.entries.clone()))
            })
            .collect()
    }
}

/// Entries and input evidence from one selected main file.
pub struct StorybookStories {
    /// Main file path relative to the source root.
    pub main: String,
    /// Normalized entries for root discovery and story titles.
    pub entries: Vec<StorybookEntry>,
    /// Content digests and absent or unreadable candidates under repository-relative paths.
    pub inputs: StorybookInputs,
    /// Installation directories that the main file's load used.
    pub dependency_directories: Vec<String>,
}

/// Read Storybook configuration with the runtime of the selected source side.
#[cfg_attr(any(test, feature = "mock"), unimock::unimock(api = StorybookReaderMock))]
pub trait StorybookReader: Send + Sync {
    /// Run one main file. Require its stories when the folder selects sources.
    fn read(
        &self,
        config: &ResolvedConfig,
        folder: &str,
        required: bool,
    ) -> Result<StorybookStories>;
}

/// Load each needed main file once and replace each pending root with its entries.
pub fn expand(
    config: &mut ResolvedConfig,
    tree: &dyn SourceTree,
    reader: &dyn StorybookReader,
) -> Result<()> {
    if !config.needs_storybook() {
        return Ok(());
    }
    let folders: Vec<_> = (0..config.roots.len())
        .map(|index| config.storybook_folder(config.part_index_for_root(index)))
        .collect();
    let required: BTreeSet<_> = config
        .roots
        .iter()
        .zip(&folders)
        .filter(|(root, _)| root.pending_storybook())
        .map(|(_, folder)| folder.as_str())
        .collect();
    let mut loaded = BTreeMap::new();
    let mut expanded = Vec::new();
    for (index, (root, folder)) in config.roots.iter().zip(&folders).enumerate() {
        let mut root = root.clone();
        root.storybook.configured_index = Some(index);
        if !config.reads_storybook(index) {
            expanded.push(root);
            continue;
        }

        let folder = folder.as_str();
        let main = match loaded.entry(folder) {
            Entry::Occupied(entry) => entry.into_mut(),
            Entry::Vacant(entry) => {
                let stories = reader.read(config, folder, required.contains(folder))?;
                let main = Arc::new(MainFile {
                    path: stories.main,
                    entries: Arc::new(stories.entries),
                    inputs: stories
                        .inputs
                        .with_projected_aliases(tree, &config.repo_root),
                    dependency_directories: stories.dependency_directories,
                });
                entry.insert(main)
            }
        };
        root.storybook.main = Some(main.clone());
        if !root.pending_storybook() {
            expanded.push(root);
            continue;
        }
        if main.entries.is_empty() {
            return Err(invalid(
                MessageText::from(fixed!("root matches no file: ")).input(display_folder(folder)),
            ));
        }
        for (entry_index, entry) in main.entries.iter().enumerate() {
            let error = |reason: MessageText| {
                invalid(
                    MessageText::new()
                        .input(&main.path)
                        .fixed(fixed!(": stories["))
                        .input(entry_index)
                        .fixed(fixed!("]: "))
                        .append(reason),
                )
            };
            let mut effective = root.clone();
            discovery::apply(&mut effective, tree, &config.repo_root, entry).map_err(error)?;
            effective.storybook.entry = Some(entry_index);
            expanded.push(effective);
        }
    }
    let mut known: BTreeSet<_> = config.authored_inputs.iter().cloned().collect();
    for folder in required {
        let main = &loaded[folder];
        for path in main.inputs.versions.inputs.keys() {
            let path = config.repo_root.join(path);
            if known.insert(path.clone()) {
                config.authored_inputs.push(path);
            }
        }
    }
    config.roots = expanded;
    Ok(())
}

pub(crate) fn display_folder(folder: &str) -> &str {
    if folder.is_empty() { "." } else { folder }
}
