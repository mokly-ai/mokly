//! Replay and dependency records of the Vite graph of one setup.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::compiled::ViteModuleFetch;
use crate::results::Module;

/// One graph's virtual entry, consumed modules, and input identity.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct ViteFolderGraph {
    /// The setup of the graph, which names the graph: the repository-relative
    /// Storybook folder of a Storybook setup, or `./` and the repository-relative
    /// base folder of an app setup, as [`ViteFolderGraph::app_setup`] gives it.
    pub folder: String,
    /// Entries and stories that this graph evaluates.
    pub roots: Vec<String>,
    /// The state of each deferred renderer import of this graph, by the
    /// repository-relative renderer module that the parts name. A renderer that
    /// the graph does not defer has no state.
    pub renderers: BTreeMap<String, ViteRendererState>,
    /// Graph name of each root and of each ready renderer, by its repository-relative
    /// path.
    pub root_modules: BTreeMap<String, String>,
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
    /// The workspace layout files that changed after a lookup of this graph read them.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub changed_layouts: Vec<String>,
}

/// The prefix of the `folder` of an app setup graph.
const APP_SETUP: &str = "./";

impl ViteFolderGraph {
    /// The `folder` of the graph of the app setup of the repository-relative base
    /// folder `base`: `./` and the base folder, so `./` for the repository root. No
    /// Storybook folder has this form, because a repository-relative path has no
    /// `.` segment.
    pub fn app_setup(base: &str) -> String {
        format!("{APP_SETUP}{base}")
    }

    /// The repository-relative base folder of the app setup that a graph `folder`
    /// names, or none for the folder of a Storybook setup.
    pub fn app_setup_base(folder: &str) -> Option<&str> {
        folder.strip_prefix(APP_SETUP)
    }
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

/// The outcome of compiling one deferred renderer import of a folder graph.
#[derive(Clone, Debug, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum ViteRendererState {
    /// The graph's fetches include the renderer and its dependencies.
    Ready,
    Failed {
        /// The compile diagnostic for a graph that needs the renderer.
        message: String,
    },
}
