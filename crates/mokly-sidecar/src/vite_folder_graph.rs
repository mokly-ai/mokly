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
    /// Separate capture of a renderer that this graph may need at evaluation.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub renderer_capture: Option<ViteRendererCapture>,
    /// Each fetch indexed by the requested URL and importer.
    pub fetches: Vec<ViteModuleFetch>,
    /// Local export declarations, indexed by transformed module id.
    pub declared_exports: BTreeMap<String, Vec<String>>,
    /// Authored import requests with the modules they select in this graph.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<ViteImportResolution>>")]
    pub import_resolutions: Vec<ViteImportResolution>,
    /// Ordered import edges, with the bytes that this graph consumed.
    pub module_graph: Vec<Module>,
    /// Digest of the setup inputs of this graph.
    pub setup_digest: String,
    /// Logical extra inputs of this graph.
    pub metadata_inputs: BTreeMap<String, Option<String>>,
}

/// Evidence for a split between two Vite setups.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
pub struct ViteImportResolution {
    /// Repository-relative source path of the importer.
    pub importer: String,
    /// Specifier written by the importer.
    pub specifier: String,
    /// Resolved module name, including its query variant.
    pub target: String,
    /// Repository-relative source path for diagnostics.
    pub file: String,
}

/// Renderer fetches or their failure, selected only for a React graph.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum ViteRendererCapture {
    Ready {
        /// URL used to import the renderer.
        entry: String,
        /// Replay records for the renderer and its dependencies.
        fetches: Vec<ViteModuleFetch>,
        /// Local export declarations keyed by module id.
        #[serde(rename = "declaredExports")]
        declared_exports: BTreeMap<String, Vec<String>>,
    },
    Failed {
        /// The compile diagnostic for a graph that needs the renderer.
        message: String,
    },
}
