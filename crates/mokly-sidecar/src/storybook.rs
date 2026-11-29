//! Source-side Storybook configuration discovery over the sidecar protocol.

use std::collections::BTreeMap;
use std::sync::Arc;

use mokly_model::storybook::StorybookMain;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::ModuleResolution;
use crate::postcss_evidence::Read;

/// The Storybook folder of each stories file and any main files already loaded.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(untagged)]
pub enum StorybookFolders {
    /// Main files loaded by the configuration reader and shared by the bundle.
    Loaded {
        /// Repository-relative Storybook folder of each stories file.
        files: BTreeMap<String, String>,
        /// Loaded main files keyed by Storybook folder.
        mains: BTreeMap<String, Arc<StorybookMain>>,
    },
    /// Folder assignments when bundling has no earlier main reads.
    Files(BTreeMap<String, String>),
}

impl StorybookFolders {
    /// Keep the folder map alone when no main file has been loaded.
    pub fn new(
        files: BTreeMap<String, String>,
        mains: BTreeMap<String, Arc<StorybookMain>>,
    ) -> Self {
        if mains.is_empty() {
            Self::Files(files)
        } else {
            Self::Loaded { files, mains }
        }
    }

    /// Repository-relative Storybook folder of each stories file.
    pub fn files(&self) -> &BTreeMap<String, String> {
        match self {
            Self::Loaded { files, .. } | Self::Files(files) => files,
        }
    }

    pub(crate) fn is_empty(&self) -> bool {
        matches!(self, Self::Files(files) if files.is_empty())
    }
}

impl Default for StorybookFolders {
    fn default() -> Self {
        Self::Files(BTreeMap::new())
    }
}

/// Read one Storybook folder before source discovery.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ReadStorybookParams {
    /// Working source root or the base extraction, used as the worker's directory.
    pub source_root: String,
    /// Directory of the Mokly configuration, relative to the source root.
    pub configuration_directory: String,
    /// Storybook folder relative to the source root.
    pub folder: String,
    /// Physical roots that the selected side maps into its source tree.
    pub repository_roots: Vec<String>,
    /// This side's selected package lookup settings and dependency tier.
    pub module_resolution: ModuleResolution,
    /// Permit missing or unreadable main files when discovery already has a directory.
    #[serde(default, skip_serializing_if = "crate::methods::disabled")]
    #[ts(optional, as = "Option<bool>")]
    pub optional: bool,
}

/// The outcome of loading a Storybook main file for discovery.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(untagged)]
pub enum ReadStorybookReply {
    /// A loaded main file and its normalized entries.
    Loaded(ReadStorybookResult),
    /// The selected main file could not supply valid stories.
    Failed {
        /// The main file path and the reason it failed.
        #[serde(rename = "mainError")]
        main_error: String,
    },
}

/// The selected main file, its stories entries, and the inputs that it used.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ReadStorybookResult {
    /// Selected main file relative to the source root.
    pub main: String,
    /// Main data for root selection, story IDs, and renderer lookup.
    #[serde(flatten)]
    pub loaded: StorybookMain,
    /// Distinct whole-file digests under repository-relative paths.
    pub inputs: Vec<Read>,
    /// Repository-relative candidate names observed without a file.
    pub absent_inputs: Vec<String>,
    /// Repository-relative main candidates that could not be read.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub unreadable_inputs: Vec<String>,
    /// Installation directories used by the loader, relative to the dependency root.
    pub dependency_directories: Vec<String>,
}

/// The preview choice made before compiling the stories of one folder.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct PreviewSelection {
    /// First regular preview file in Storybook order, if present.
    pub selected: Option<PreviewModule>,
    /// Candidate paths observed without a regular file.
    pub absent: Vec<String>,
}

/// The written path, its resolved file, and the compiler's module name.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct PreviewModule {
    /// Repository-relative name selected by the probe.
    pub path: String,
    /// Resolved filename relative to the source root, or absolute when outside it.
    pub file: String,
    /// Logical name of the compiler's entry edge target, if the graph names it.
    pub module: Option<String>,
}
