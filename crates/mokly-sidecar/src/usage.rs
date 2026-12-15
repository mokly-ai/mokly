//! Render drafts that the core validates before building view usage records.

use std::collections::BTreeMap;

use mokly_model::wire_props::ComponentWireValue;
use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::methods::disabled;

/// Original input owner, independent of physical placement.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum InputOwner {
    /// Inputs belong to the rendered entry.
    Entry,
    /// Inputs belong to a registered instance.
    Instance {
        /// Parent logical instance key.
        #[serde(rename = "instanceKey")]
        instance_key: String,
    },
}

/// Optional JSX invocation location.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
pub struct InvocationSource {
    /// Repository-relative POSIX file path.
    pub path: String,
    /// One-based source line.
    pub line: u64,
    /// One-based source column.
    pub column: u64,
}

/// One rendered placement of a logical component instance.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct InstanceDraft {
    /// Fragment-local placement id, also present in the marker.
    pub region_id: String,
    /// Canonical logical instance key.
    pub key: String,
    /// Effective local instance id.
    pub id: String,
    /// Resolved registered component path.
    pub component_path: String,
    /// Original input owner.
    pub owner: InputOwner,
    /// Original receiving slot, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub slot_key: Option<String>,
    /// Zero-based encounter order in the input scope.
    pub order: u64,
    /// Canonical tagged data props.
    #[serde(deserialize_with = "crate::draft_props::deserialize")]
    pub props: BTreeMap<String, ComponentWireValue>,
    /// Canonical props digest.
    pub props_key: String,
    /// The resolved id has a numeric collision suffix.
    #[serde(default, skip_serializing_if = "disabled")]
    #[ts(optional, as = "Option<bool>")]
    pub numbered: bool,
    /// Invocation source when the JSX development shim supplies it.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source: Option<InvocationSource>,
}

/// One supplied slot, including slots that the adapter does not render.
#[derive(Clone, Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct SlotDraft {
    /// Canonical receiving slot key.
    pub key: String,
    /// Receiving logical instance key.
    pub instance_key: String,
    /// Name of a declared slot or an implicit slot of a story component use.
    /// See docs/protocol/mokly-component-usage-records.md.
    pub name: String,
    /// Original input owner.
    pub owner: InputOwner,
    /// Earlier receiving slot when the value is forwarded.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source_slot_key: Option<String>,
    /// Receiving instance placement id.
    pub instance_region_id: String,
    /// Slot placement ids in render order; empty when unused.
    pub region_ids: Vec<String>,
}
