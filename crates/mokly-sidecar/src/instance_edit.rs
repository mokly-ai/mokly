//! The temporary prop edit of one component instance in a render request.

use std::collections::{BTreeMap, BTreeSet};

use serde::{Deserialize, Serialize};
use serde_json::Value;
use ts_rs::TS;

/// Edits by fragment-local instance key.
pub type InstanceEdits = BTreeMap<String, InstanceEdit>;

/// The edited top-level props of one instance.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct InstanceEdit {
    /// The instance's component. An edit never applies to another component.
    pub component_path: String,
    /// The validated values that replace the instance's own values.
    pub set: BTreeMap<String, Value>,
    /// The optional props that the instance leaves out.
    pub unset: BTreeSet<String>,
}
