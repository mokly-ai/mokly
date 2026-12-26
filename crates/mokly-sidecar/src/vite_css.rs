//! The request to transform one stylesheet through the side's Vite setup.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::{Bundle, ExpectedWrites};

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
