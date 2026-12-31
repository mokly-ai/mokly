//! Browser compilation requests and the files of each selected part.

use std::collections::BTreeMap;

use mokly_model::data::Props;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::bindings::EntryBinding;
use crate::methods::ColorScheme;

/// Compile the selected parts of a loaded head generation.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct BundleLiveParams {
    /// Loaded generation with its CSS class maps and catalogue bindings.
    pub generation: String,
    /// Zero-based part indices in the order requested by the core.
    pub parts: Vec<u32>,
}

/// Independent outcomes in request order.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct BundleLiveResult {
    /// The success or diagnostic of each requested part.
    pub parts: Vec<LivePartResult>,
}

/// Browser compile outcome for one part.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(tag = "status", rename_all = "camelCase")]
pub enum LivePartResult {
    /// Files ready to write and a module for each eligible definition handle.
    Compiled {
        /// Requested part index.
        part: u32,
        /// Browser modules, including shared chunks.
        files: Vec<LiveBundleFile>,
        /// Definition handles to file names. Variants use the parent's module.
        modules: BTreeMap<String, String>,
        /// Definition handles that stay static, with their source diagnostic.
        unavailable: BTreeMap<String, String>,
    },
    /// The selected compiler or source kind does not have a browser compile.
    Unsupported {
        /// Requested part index.
        part: u32,
        /// Reason the part stays static.
        diagnostic: String,
    },
    /// The browser compile did not produce files for the part.
    Failed {
        /// Requested part index.
        part: u32,
        /// Bundle diagnostic with logical source locations.
        diagnostic: String,
    },
}

/// One browser module under the live output directory.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct LiveBundleFile {
    /// Content-derived file name without a directory prefix.
    pub name: String,
    /// JavaScript module text.
    pub text: String,
}

/// Screen and component data passed through a version 1 live map.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct LiveRenderData {
    /// Effective parent or variant identity.
    pub entry: EntryBinding,
    /// Saved JSON data props.
    pub props: Props,
    /// Effective viewport identifier.
    pub viewport: String,
    /// Effective colour scheme.
    pub color_scheme: ColorScheme,
    /// Authored variant slug. Its saved React slots come from the compiled definition.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant: Option<String>,
    /// Folder from which the static composer resolves a relative logical link.
    pub link_base: String,
    /// Document-relative URL of the link table for these view axes.
    pub link_table: String,
}

/// Shared destinations selected by the static composer for one view of each entry.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(deny_unknown_fields)]
pub struct LiveLinkTable {
    /// Link table format version.
    #[ts(type = "1")]
    pub version: u8,
    /// Canonical logical paths to file routes inside the generated namespace.
    pub routes: BTreeMap<String, String>,
}
