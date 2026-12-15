//! Normalized Storybook entries shared by root discovery and the sidecar.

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
