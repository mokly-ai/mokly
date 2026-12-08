//! Inputs compiled into one unevaluated bundle.

use std::collections::BTreeMap;
use std::sync::Arc;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::{ModuleResolution, disabled};

/// Inputs compiled into one unevaluated bundle.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "BundleParams")]
pub struct Bundle {
    /// Opt-in project Vite compilation; omission preserves esbuild settings bytes.
    #[serde(default, skip_serializing_if = "disabled")]
    #[ts(optional, as = "Option<bool>")]
    pub vite: bool,
    /// Extra setup inputs for an enabled Vite adapter.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub vite_inputs: Option<Arc<ViteSetupInputs>>,
    /// Core input digest that isolates resolved bindings and CSS Modules lifetimes.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub evaluation: Option<String>,
    /// Entry module files.
    pub entry_files: Vec<String>,
    /// The parts of the configuration, in configuration order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<_>")]
    pub parts: Vec<BundlePart>,
    /// Repository-relative stories files in compile order.
    pub stories_files: Vec<String>,
    /// The part of each entry module and stories file, as its position in `parts`.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<_>")]
    pub file_parts: BTreeMap<String, usize>,
    /// Authored story use naming props. Omission selects the default order.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub instance_name_props: Option<Vec<String>>,
    /// Repository-relative Storybook folder of each stories file.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<_>")]
    pub storybook_folders: BTreeMap<String, String>,
    /// Consumer resolution policy.
    pub module_resolution: ModuleResolution,
    /// Source checkout or extracted base root.
    pub source_root: String,
    /// Configuration directory relative to the side source root.
    pub configuration_directory: String,
    /// Physical repository roots whose local packages map into this side.
    pub repository_roots: Vec<String>,
}

/// One part of the configuration, with the settings that its compile and its
/// renders need.
#[derive(Clone, Debug, Default, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct BundlePart {
    /// Optional consumer renderer module of the part, as a repository-relative
    /// path without `.` or `..` segments.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub renderer: Option<String>,
    /// The effective Storybook folder of the part, as a repository-relative
    /// path: the folder that its `storybook` field names, or `.storybook` in its
    /// base folder. The sidecar checks whether the folder exists.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub storybook: Option<String>,
}

/// Setup inputs needed by both JavaScript and stylesheet compilation.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ViteSetupInputs {
    /// Repository files named by rebuild rules, in path order.
    pub rebuild_files: Vec<String>,
    /// Repository-relative Storybook folders in root configuration order.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub storybook_folders: Vec<String>,
    /// JavaScript entry files and the Storybook folders of their discovered roots.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, String>>")]
    pub entry_folders: BTreeMap<String, String>,
    /// Optional setup file relative to this side's source root.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub config: Option<String>,
    /// Working dotenv candidates available to a historical setup.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub base_env: Option<ViteBaseEnv>,
}

/// Source selection for dotenv reads against an immutable base extraction.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ViteBaseEnv {
    /// Root containing the untracked working copies.
    pub working_root: String,
    /// Repository-relative dotenv candidates and link targets in the working index.
    pub indexed: Vec<String>,
    /// Pinned tree entries that can be final dotenv targets.
    pub pinned: Vec<String>,
    /// Committed link targets by repository path. An unreadable target is absent.
    pub links: BTreeMap<String, Option<String>>,
}
