//! Source-side Storybook configuration discovery over the sidecar protocol.

use mokly_model::storybook::StorybookEntry;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::ModuleResolution;
use crate::postcss_evidence::Read;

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
    /// Permit fallback to empty entries when discovery already has a directory.
    #[serde(default, skip_serializing_if = "crate::methods::disabled")]
    #[ts(optional, as = "Option<bool>")]
    pub optional: bool,
}

/// The outcome of loading a Storybook main file for discovery.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(untagged)]
pub enum ReadStorybookReply {
    /// A configuration read with its normalized entries and input evidence.
    Loaded(ReadStorybookResult),
    /// The selected main file could not supply valid stories.
    Failed(ReadStorybookFailure),
}

/// A main file without valid stories, and the files whose change can repair it.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ReadStorybookFailure {
    /// The main file path and the reason it failed.
    pub main_error: String,
    /// The files of the failed read.
    pub reads: FailedMainReads,
}

/// The input evidence of a main file without valid stories.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FailedMainReads {
    /// Distinct whole-file digests under repository-relative paths.
    pub inputs: Vec<Read>,
    /// Repository-relative candidate names observed without a file.
    pub absent_inputs: Vec<String>,
    /// Repository-relative main candidates that could not be read.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub unreadable_inputs: Vec<String>,
}

/// The selected main file, its stories entries, and the inputs that it used.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ReadStorybookResult {
    /// Selected main file or missing main pattern, relative to the source root.
    pub main: String,
    /// Normalized stories entries for root discovery and story IDs.
    pub entries: Vec<StorybookEntry>,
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

/// The files that one load of `main.*` read and also changed itself, so that Serve can tell
/// these writes from an edit.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct MainWrites {
    /// Working source root or the base extraction, with its links resolved.
    pub source_root: String,
    /// Each file that the load read, relative to the source root.
    pub inputs: Vec<String>,
    /// The inputs that the load changed.
    pub written: Vec<WrittenInput>,
}

/// An input of a `main.*` load as the load left it.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct WrittenInput {
    /// Path relative to the source root.
    pub path: String,
    /// Digest of each content that the load read before it changed the file, or null for no file.
    pub read: Vec<Option<String>>,
    /// Digest of the whole file, or null for no file.
    pub digest: Option<String>,
    /// The state of the file as `device:file:length:modified`, or null for no file.
    pub state: Option<String>,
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
