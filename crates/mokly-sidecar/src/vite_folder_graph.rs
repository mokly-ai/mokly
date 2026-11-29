//! Replay and dependency records of one Storybook folder's Vite graph.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::compiled::ViteModuleFetch;
use crate::results::Module;

/// One graph's virtual entry, consumed modules, and input identity.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct ViteFolderGraph {
    /// Repository-relative Storybook folder.
    pub folder: String,
    /// Entries and stories that this graph evaluates.
    pub roots: Vec<String>,
    /// This graph captures a configured React renderer.
    pub renderer: bool,
    /// Each fetch indexed by the requested URL and importer.
    pub fetches: Vec<ViteModuleFetch>,
    /// Local export declarations, indexed by transformed module id.
    pub declared_exports: BTreeMap<String, Vec<String>>,
    /// Resolved logical modules and the original specifiers that select them.
    pub resolved_imports: BTreeMap<String, Vec<String>>,
    /// Ordered import edges, with the bytes that this graph consumed.
    pub module_graph: Vec<Module>,
    /// Digest of the setup inputs of this graph.
    pub setup_digest: String,
    /// Logical extra inputs of this graph.
    pub metadata_inputs: BTreeMap<String, Option<String>>,
}
