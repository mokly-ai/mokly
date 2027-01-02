//! The request to transform one stylesheet through the side's Vite setup, and its result.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::{Bundle, ExpectedWrites};
use crate::vite_env::ViteEnvInput;
use crate::vite_recipe::StorybookLinks;

/// One stylesheet to transform through the side's Vite setup.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "TransformViteCssParams")]
pub struct TransformViteCss {
    /// Side source and installation settings, without JavaScript entries.
    pub setup: Bundle,
    /// The owner of the setup that transforms the stylesheet: the graph that
    /// imports it, or the owner part of a stylesheet that no graph imports. A
    /// stylesheet of the one graph of a catalogue with one setup names none and
    /// takes the setup of the first part, which every part shares.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub owner: Option<ViteCssOwner>,
    /// Logical source name used for attribution.
    pub stylesheet: String,
    /// Selected physical source file.
    pub file: String,
    /// The files that a project plugin can write again while this request runs, as for a bundle.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub expected_writes: Option<ExpectedWrites>,
}

/// Inline stylesheet and file evidence from one Vite transform.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "ViteCssResult")]
pub struct ViteCss {
    /// Transformed CSS, before Mokly's asset rewriting and delivery.
    pub text: String,
    /// Vite's default map from local class names to scoped names.
    pub class_map: BTreeMap<String, String>,
    /// Named bindings in Vite's stylesheet module.
    pub named_exports: BTreeMap<String, String>,
    /// Digest of the selected stylesheet bytes.
    pub source_digest: String,
    /// Files reached by this transform, including files read by `composes`.
    pub dependencies: BTreeMap<String, Option<String>>,
    /// Logical importers of dependencies that the resolver read without a report.
    pub imported_by: BTreeMap<String, String>,
    /// The paths through a symbolic link by which the imports of this transform reached a
    /// dependency, and each path to which those links lead.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub import_links: Vec<String>,
    /// Setup and resolution inputs, including missing watch candidates.
    pub metadata_inputs: BTreeMap<String, Option<String>>,
    /// The names of `metadataInputs` with no file where Serve limits the rebuilds of a new one.
    #[serde(default, skip_serializing_if = "BTreeSet::is_empty")]
    #[ts(optional, as = "Option<BTreeSet<String>>")]
    pub limited_places: BTreeSet<String>,
    /// The inputs that a plugin loaded through Node during this transform and that no lookup of
    /// Mokly read, also when the plugin reports them. A plugin can write such a file again after
    /// its use.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub late_inputs: Vec<String>,
    /// The repository files of a base that the process of the transform wrote. The setup of the
    /// base can write a file of its commit, and the transform can then use the new text.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    #[ts(optional, as = "Option<Vec<String>>")]
    pub written_inputs: Vec<String>,
    /// The state at the end of the request of each file that changed while it ran and that Vite
    /// or a plugin can keep in memory, such as a workspace layout file.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub changed_layouts: BTreeMap<String, Option<String>>,
    /// The file names in each directory where a new file can change a lookup.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Vec<String>>>")]
    pub metadata_directories: BTreeMap<String, Vec<String>>,
    /// The lookup directories that changed while the request ran, by their logical names, each
    /// with the files that can win a lookup and appeared there in this and the earlier requests.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Vec<String>>>")]
    pub changed_directories: BTreeMap<String, Vec<String>>,
    /// The Storybook folder candidates and the directories they select. A request that names a graph gets only the folder of that graph.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, Option<String>>>")]
    pub storybook_setups: BTreeMap<String, Option<String>>,
    /// The links that each of these candidates passes, with their written targets. A broken one also gives, with none, the first path that must become a directory.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    #[ts(optional, as = "Option<BTreeMap<String, StorybookLinks>>")]
    pub storybook_links: BTreeMap<String, StorybookLinks>,
    /// Dotenv paths used for reuse validation, with their logical identity.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub env_inputs: Option<Vec<ViteEnvInput>>,
}

/// The owner of the Vite setup that transforms one stylesheet.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Deserialize, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum ViteCssOwner {
    /// The graph that imports the stylesheet, by the name that the `folder` of
    /// its folder graph carries: a Storybook folder, or an app setup.
    Graph {
        /// The name of the graph.
        name: String,
    },
    /// The owner part of a stylesheet that no graph imports, whose setup
    /// transforms it.
    Part {
        /// The position of the part in the `parts` of the request.
        index: usize,
    },
}

/// The class maps and named bindings installed for one graph before evaluation.
#[derive(Clone, Debug, Default, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct ViteCssModuleMaps {
    /// Logical stylesheet path to original-name/scoped-name map.
    pub class_maps: BTreeMap<String, BTreeMap<String, String>>,
    /// The named CSS Module bindings of the same graph.
    pub named_exports: BTreeMap<String, BTreeMap<String, String>>,
}
