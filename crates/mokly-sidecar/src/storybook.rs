//! Source-side Storybook configuration discovery over the sidecar protocol.

use std::collections::{BTreeMap, BTreeSet};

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
    /// The folders of this load. None for a side without rebuilds.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub main_folders: Option<MainFolders>,
}

/// Where a load of `main.*` that starts a process or a thread finds what these change, because it
/// sees none of their calls.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct MainFolders {
    /// The folders of the source roots, relative to the source root.
    pub roots: BTreeSet<String>,
    /// The folders in which an earlier load changed a path, relative to the source root. The load
    /// keeps the state of each file there. A state for each file of `roots` would take too long.
    pub known: BTreeSet<String>,
    /// The paths that changed lately although no load named them, relative to the source root. A
    /// process can write into such a file and leave it in its place, and each can lie outside
    /// `roots`. The load compares each of them and the names beside it.
    pub paths: BTreeSet<String>,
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

/// What one load of `main.*` read and changed, so that Serve can tell its writes from an edit.
/// A Vite request reports the state files of the installation that changed while it ran in the same
/// way, without inputs.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct MainLoad {
    /// Working source root or the base extraction, with its links resolved.
    pub source_root: String,
    /// Each file that the load read, relative to the source root, with the digest of each content
    /// that the load found before it changed the file itself, or null for no file.
    pub inputs: BTreeMap<String, Vec<Option<String>>>,
    /// The files that the load changed.
    pub written: Vec<WrittenFile>,
    /// The paths of `written` that are links to a file.
    pub links: BTreeSet<String>,
    /// Each folder that the load made, moved, or copied, relative to the source root, with the
    /// names that the load left in it. A folder that the load removed is absent in `written`.
    pub folders: BTreeMap<String, BTreeSet<String>>,
    /// What the load found at each path of `written` and `folders` before it changed the path the
    /// first time, or null for nothing. A path without a known content is left out.
    pub found: BTreeMap<String, Option<FoundPath>>,
    /// Each path that the load left as a link to a folder or as a link that leads nowhere.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, FolderLink>>")]
    pub folder_links: BTreeMap<String, FolderLink>,
    /// Each folder whose entries changed during a load that started a process or a thread. A
    /// temporary path that came and went there is in no other field.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, FolderEntries>>")]
    pub entries: BTreeMap<String, FolderEntries>,
    /// Whether the load started a process or a thread, so that it can have changed other paths too.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[ts(optional, as = "Option<bool>")]
    pub helped: bool,
}

/// A link that leads to a folder or nowhere.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct FolderLink {
    /// The target as the link writes it.
    pub target: String,
    /// The identity of the folder that the link reaches, or an empty text for nothing.
    pub folder: String,
    /// Whether the load made that folder too, so that the next load makes another one there.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[ts(optional, as = "Option<bool>")]
    pub made: bool,
}

/// When an entry of a folder last appeared, left, or got another name, in nanoseconds since 1970.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct FolderEntries {
    /// The time that the load found, or null for a folder that the load made.
    pub found: Option<String>,
    /// The time that the load left.
    pub left: String,
}

/// A path before a load of `main.*` changed it.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(untagged)]
pub enum FoundPath {
    /// The state of a file as `device:file:length:modified`.
    File(String),
    /// The names in a folder.
    Folder(BTreeSet<String>),
    /// A link to a folder, or a link that leads nowhere.
    Link(FolderLink),
}

/// A file as a load of `main.*` left it.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct WrittenFile {
    /// Path relative to the source root.
    pub path: String,
    /// Digest of the whole file, or null for no file and for a file that changed again before the
    /// load ended.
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
