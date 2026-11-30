//! Expand Storybook-owned roots before discovery on either source tree.

use std::collections::btree_map::Entry;
use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use mokly_source_interface::tree::SourceTree;

use crate::config_types::{ResolvedConfig, ResolvedRoot};
use crate::config_validation::invalid;
use crate::discovery::{SourceFile, SourceKind};
use crate::error::Result;

mod discovery;
mod inputs;
pub use self::inputs::StorybookInputs;
pub use mokly_model::storybook::{StorybookEntry, StorybookMain};

/// Repository-relative Storybook folder and the provenance of an expanded root.
#[derive(Clone, Debug, PartialEq)]
pub struct ResolvedStorybook {
    folder: String,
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

impl ResolvedStorybook {
    /// Repository-relative POSIX folder, empty for the repository itself.
    pub fn as_str(&self) -> &str {
        &self.folder
    }
}

impl From<&str> for ResolvedStorybook {
    fn from(folder: &str) -> Self {
        folder.to_owned().into()
    }
}

impl From<String> for ResolvedStorybook {
    fn from(folder: String) -> Self {
        Self {
            folder,
            configured_index: None,
            main: None,
            entry: None,
        }
    }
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

    /// Main file path and authored stories index of an expanded root.
    pub(crate) fn storybook_entry(&self) -> Option<(&str, usize)> {
        Some((&self.storybook.main.as_ref()?.path, self.storybook.entry?))
    }

    fn reads_storybook(&self) -> bool {
        self.pending_storybook()
            || self.input.storybook_url().is_some() && self.storybook.main.is_none()
    }
}

impl ResolvedConfig {
    /// Whether a Storybook folder needs to be read for discovery or story titles.
    pub fn needs_storybook(&self) -> bool {
        self.roots.iter().any(ResolvedRoot::reads_storybook)
    }

    /// Local input paths and all versions for watch.
    pub fn storybook_inputs(&self) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        self.observed_storybook_inputs(false)
    }

    /// Inputs of Storybook folders that select render sources.
    pub fn storybook_discovery_inputs(&self) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        self.observed_storybook_inputs(true)
    }

    /// Dependency directories used by Storybook folders that select render sources.
    pub fn storybook_discovery_dependency_directories(&self) -> impl Iterator<Item = &str> {
        self.storybook_files(true)
            .flat_map(|main| main.dependency_directories.iter().map(String::as_str))
    }

    fn observed_storybook_inputs(
        &self,
        discovery_only: bool,
    ) -> BTreeMap<&str, BTreeSet<Option<&str>>> {
        let mut inputs = BTreeMap::<_, BTreeSet<_>>::new();
        for main in self.storybook_files(discovery_only) {
            for (path, versions) in &main.inputs.versions.inputs {
                let digests = versions.iter().filter_map(|version| version.whole_digest());
                inputs
                    .entry(path.as_str())
                    .or_default()
                    .extend(digests.map(Some));
            }
            for path in &main.inputs.absent {
                inputs.entry(path.as_str()).or_default().insert(None);
            }
            for path in &main.inputs.unreadable {
                inputs.entry(path.as_str()).or_default();
            }
        }
        inputs
    }

    /// Merge the file observations of all loaded folders.
    pub fn storybook_evidence(&self) -> StorybookInputs {
        let mut inputs = StorybookInputs::default();
        for main in self.storybook_files(false) {
            inputs.versions.extend(main.inputs.versions.clone());
            inputs.absent.extend(main.inputs.absent.iter().cloned());
            inputs
                .unreadable
                .extend(main.inputs.unreadable.iter().cloned());
        }
        inputs
    }

    /// Repository files attempted by Storybook, for output protection.
    pub fn storybook_read_paths(&self) -> impl Iterator<Item = &str> {
        self.storybook_files(false).flat_map(|main| {
            main.inputs
                .versions
                .inputs
                .keys()
                .chain(&main.inputs.unreadable)
                .map(String::as_str)
        })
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
                let storybook = &self.roots[file.root_index].storybook;
                let main = storybook.main.as_ref()?;
                Some((storybook.folder.clone(), main.entries.clone()))
            })
            .collect()
    }

    fn storybook_files(&self, discovery_only: bool) -> impl Iterator<Item = &MainFile> {
        self.roots
            .chunk_by(|left, right| {
                left.storybook.configured_index == right.storybook.configured_index
            })
            .filter_map(move |roots| {
                let root = roots.first()?;
                if discovery_only && !root.from_storybook_main() {
                    return None;
                }
                root.storybook.main.as_deref()
            })
    }
}

/// Entries and input evidence from one selected main file.
pub struct StorybookStories {
    /// Main file path relative to the source root.
    pub main: String,
    /// Normalized entries and evidence of the configuration read.
    pub loaded: StorybookMain,
    /// Content digests and absent candidates under repository-relative POSIX paths.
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
    let required: BTreeSet<_> = config
        .roots
        .iter()
        .filter(|root| root.pending_storybook())
        .map(|root| root.storybook.as_str())
        .collect();
    let mut loaded = BTreeMap::new();
    let mut expanded = Vec::new();
    for (index, root) in config.roots.iter().enumerate() {
        let mut root = root.clone();
        root.storybook.configured_index = Some(index);
        if !root.reads_storybook() {
            expanded.push(root);
            continue;
        }

        let folder = root.storybook.folder.as_str();
        let main = match loaded.entry(folder.to_owned()) {
            Entry::Occupied(entry) => entry.into_mut(),
            Entry::Vacant(entry) => {
                let stories = reader.read(config, folder, required.contains(folder))?;
                let main = Arc::new(MainFile {
                    path: stories.main,
                    entries: Arc::new(stories.loaded.entries),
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
            return Err(invalid(format!(
                "root matches no file: {}",
                display_folder(folder)
            )));
        }
        for (entry_index, entry) in main.entries.iter().enumerate() {
            let error = |reason: String| {
                invalid(format!("{}: stories[{entry_index}]: {reason}", main.path))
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
