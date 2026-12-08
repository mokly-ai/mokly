//! The request to transform one stylesheet through the side's Vite setup.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::Bundle;

/// One stylesheet to transform through the side's Vite setup.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
#[ts(rename = "TransformViteCssParams")]
pub struct TransformViteCss {
    /// Side source and installation settings, without JavaScript entries.
    pub setup: Bundle,
    /// The graph of a stylesheet imported by JavaScript, as the `folder` of a
    /// folder graph names it: a Storybook folder, or an app setup.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub storybook_folder: Option<String>,
    /// The deepest containing root's Storybook folder for a standalone stylesheet.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub root_storybook_folder: Option<String>,
    /// Logical source name used for attribution.
    pub stylesheet: String,
    /// Selected physical source file.
    pub file: String,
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
