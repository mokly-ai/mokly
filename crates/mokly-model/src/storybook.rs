//! Normalized Storybook main data shared by root discovery and the sidecar.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

/// A stories entry in the order and form returned by Storybook.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct StorybookEntry {
    /// Directory relative to the source root.
    pub directory: String,
    /// Storybook glob relative to the directory.
    pub files: String,
    /// Title prefix, when set by the author.
    pub title_prefix: String,
    /// Source of Storybook's import-path matcher.
    pub match_source: String,
    /// Flags of Storybook's import-path matcher.
    pub match_flags: String,
}

/// Retained output of one read of a Storybook folder's main file.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq, Eq, TS)]
#[serde(rename_all = "camelCase")]
pub struct StorybookMain {
    /// Normalized stories entries for root discovery and story titles.
    pub entries: Vec<StorybookEntry>,
    /// Project framework reported by this configuration read.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub framework: Option<String>,
    /// Loader or candidate read failure observed during this configuration read.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub loader_error: Option<String>,
    /// Physical paths and all digests or absences observed by this read.
    pub observed_inputs: BTreeMap<String, Vec<Option<String>>>,
}
