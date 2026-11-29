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
    /// Folder graph of an imported stylesheet, when selected by a JavaScript root.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub storybook_folder: Option<String>,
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
