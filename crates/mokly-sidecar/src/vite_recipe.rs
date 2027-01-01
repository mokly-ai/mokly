//! Immutable Vite compilation records for replay and reuse.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::failed_lookups::FailedLookups;
use crate::vite_env::ViteEnvInput;
use crate::vite_folder_graph::ViteFolderGraph;

/// Each link that a Storybook folder passes, with its written target, or none for a missing path.
pub type StorybookLinks = BTreeMap<String, Option<String>>;

/// A Vite generation's entry and immutable fetch transport.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct ViteRecipe {
    /// Installed Vite version for replay diagnostics.
    pub version: String,
    /// Digest of all setup inputs shared by the side's render keys.
    #[serde(
        rename = "setupDigest",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    #[ts(optional)]
    pub setup_digest: Option<String>,
    /// Dotenv paths used for reuse validation, with their logical identity.
    #[serde(rename = "envInputs", default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub env_inputs: Option<Vec<ViteEnvInput>>,
    /// Storybook setup candidates and the directories they selected.
    #[serde(
        rename = "storybookSetups",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub storybook_setups: BTreeMap<String, Option<String>>,
    /// The state at the end of the request of each file that changed while it ran and that Vite
    /// or a plugin can keep in memory, such as a workspace layout file. The metadata inputs hold
    /// the state that a lookup read.
    #[serde(
        rename = "changedLayouts",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub changed_layouts: BTreeMap<String, Option<String>>,
    /// The lookup directories that changed while the request ran, by their logical names, each
    /// with the files that can win a lookup and appeared there in this and the earlier requests.
    #[serde(
        rename = "changedDirectories",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, Vec<String>>>")]
    pub changed_directories: BTreeMap<String, Vec<String>>,
    /// The links that each setup candidate passes, with their written targets. A broken one also
    /// gives, with none, the first path that must become a directory. A candidate without links
    /// has no entry.
    #[serde(
        rename = "storybookLinks",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, StorybookLinks>>")]
    pub storybook_links: BTreeMap<String, StorybookLinks>,
    /// Virtual entry URL used by the module runner.
    pub entry: String,
    /// Each fetch indexed by the requested URL and importer.
    pub modules: Vec<ViteModuleFetch>,
    /// Declaring exports of each transformed module in a single-graph recipe.
    #[serde(
        rename = "declaredExports",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<BTreeMap<String, Vec<String>>>")]
    pub declared_exports: BTreeMap<String, Vec<String>>,
    /// Files that plugins loaded or reported while Vite transformed a module.
    #[serde(
        rename = "pluginSources",
        default,
        skip_serializing_if = "Vec::is_empty"
    )]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub plugin_sources: Vec<String>,
    /// The state of each place where a file can give a missing import of a failed renderer a
    /// target, or none for no file, by its logical name. The reuse evidence proves these states.
    #[serde(
        rename = "missingPlaces",
        default,
        skip_serializing_if = "BTreeMap::is_empty"
    )]
    #[ts(optional, as = "Option<FailedLookups>")]
    pub missing_places: FailedLookups,
    /// Built-in module identifiers of the compile runtime.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub builtins: Vec<String>,
    /// Replay records and module graphs when several Storybook folders compile.
    #[serde(
        rename = "folderGraphs",
        default,
        skip_serializing_if = "Vec::is_empty"
    )]
    #[ts(optional, as = "Option<Vec<ViteFolderGraph>>")]
    pub folder_graphs: Vec<ViteFolderGraph>,
}

/// One response to Vite's module-runner fetch protocol.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct ViteModuleFetch {
    /// Requested module URL, before resolution.
    pub url: String,
    /// Resolved importing module id, absent for the entry.
    pub importer: Option<String>,
    /// Transformed code or an external dependency.
    pub result: ViteFetchResult,
}

/// Uncached Vite fetch responses retained by the recipe.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(untagged)]
pub enum ViteFetchResult {
    /// A transformed ESM module.
    Transformed {
        /// Code for Vite's module evaluator.
        code: String,
        /// Physical source file, absent for a virtual module.
        file: Option<String>,
        /// Resolved module id, including a query variant.
        id: String,
        /// Module URL in Vite's graph.
        url: String,
        /// Whether the runner must discard a previous evaluated value.
        invalidate: bool,
    },
    /// An external module loaded by the evaluator.
    External {
        /// Physical file URL, Node builtin, or reserved Mokly key.
        externalize: String,
        /// Evaluation and export interop rule.
        r#type: ViteExternalType,
    },
}

/// The external evaluation kinds that Vite reports.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "lowercase")]
pub enum ViteExternalType {
    /// Native ESM dependency.
    Module,
    /// CommonJS dependency.
    Commonjs,
    /// Node builtin.
    Builtin,
    /// URL handled by the runtime.
    Network,
}
