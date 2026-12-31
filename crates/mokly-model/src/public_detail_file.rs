//! Entry detail v6 family and historical file shapes.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::controls::ComponentControl;
use crate::detail_positions::{InstancePosition, RangePosition, SlotPosition};
use crate::evidence::ViewEvidence;
use crate::prop_schema::PropSchema;
use crate::public_detail::{DetailMetadata, DocumentKey, InputChange, RelatedComponent, UsageRow};
use crate::public_index::True;
use crate::public_metadata::CatalogueIdentity;
use crate::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use crate::wire_props::ComponentWireProps;

/// One public detail file for a current family or a removed entry.
#[derive(Debug, Serialize, TS)]
#[serde(untagged)]
pub enum EntryDetailV6 {
    /// A current parent and its variants.
    Current(FamilyDetailFile),
    /// One removed entry.
    Historical(HistoricalDetailFile),
}

/// A family file with a publication revision.
#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct FamilyDetailFile {
    /// Publication revision, zero in static builds.
    pub revision: u64,
    /// Fields shared by both file forms, written at the top level.
    #[serde(flatten)]
    pub file: DetailFile,
}

/// An immutable historical file with a snapshot identity.
#[derive(Debug, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct HistoricalDetailFile {
    /// Snapshot identity of this removed entry.
    pub snapshot_id: String,
    /// Fields shared by both file forms, written at the top level.
    #[serde(flatten)]
    pub file: DetailFile,
}

/// Common fields of a detail file.
#[derive(Debug, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailFile {
    /// Must equal 6. Readers gate it first.
    #[ts(type = "6")]
    pub schema_version: u32,
    /// Catalogue identity.
    pub identity: CatalogueIdentity,
    /// Content identity of the file.
    pub detail_id: String,
    /// Kind shared by the entries.
    pub kind: EntryKind,
    /// Parent path, or the path of the removed entry.
    pub path: String,
    /// Shared schema of a visual file.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub prop_schema: Option<PropSchema>,
    /// Shared controls of a visual file.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub controls: Option<BTreeMap<String, ComponentControl>>,
    /// Editable properties in declaration order.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub control_order: Option<Vec<String>>,
    /// Complete current consumer rows, when proven.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub used_by: Option<Vec<UsageRow>>,
    /// Complete affected consumer rows, when proven.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub affected: Option<Vec<UsageRow>>,
    /// First-seen usage records from the file's views.
    pub records: DetailRecords,
    /// The parent and its variants in authored order, or one removed entry.
    pub entries: Vec<DetailFileEntry>,
}

/// Distinct usage records in the order the entries and views first name them.
#[derive(Debug, Default, PartialEq, Deserialize, Serialize, TS)]
pub struct DetailRecords {
    /// Logical component instances.
    pub instances: Vec<DetailInstanceRecord>,
    /// Supplied slots.
    pub slots: Vec<DetailSlotRecord>,
    /// Physical regions.
    pub ranges: Vec<DetailRangeRecord>,
}

/// One logical use. Readers compute its key, its props digest and its order in each view.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailInstanceRecord {
    /// Effective local instance id.
    pub id: String,
    /// Registered parent component path.
    pub component_id: String,
    /// Input owner.
    pub owner: DetailInputOwner,
    /// Position of the original receiving slot in `records.slots`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub slot: Option<SlotPosition>,
    /// The component's data props or the recorded props of a story component use.
    pub props: ComponentWireProps,
}

/// One supplied logical slot. Readers compute its key.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailSlotRecord {
    /// Position of the receiving instance in `records.instances`.
    pub instance: InstancePosition,
    /// Name of a declared slot or an implicit slot of a story component use.
    pub name: String,
    /// Supplier input owner.
    pub owner: DetailInputOwner,
    /// Position of the earlier forwarding slot in `records.slots`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub source_slot: Option<SlotPosition>,
}

/// One physical region in tree start order.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailRangeRecord {
    /// Sequential r-n region id.
    pub id: String,
    /// Logical record or root boundary.
    pub target: DetailRangeTarget,
    /// Nearest enclosing region id.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub parent_id: Option<String>,
}

/// Input ownership of an encoded record.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum DetailInputOwner {
    /// The entry owns these inputs.
    Entry,
    /// A containing instance owns these inputs.
    Instance {
        /// Position of the owner instance in `records.instances`.
        instance: InstancePosition,
    },
}

/// Region inspection target of an encoded range.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub enum DetailRangeTarget {
    /// Logical component instance.
    Instance {
        /// Position of the instance in `records.instances`.
        instance: InstancePosition,
    },
    /// Supplied slot placement.
    Slot {
        /// Position of the slot in `records.slots`.
        slot: SlotPosition,
    },
    /// Component own-page root boundary.
    Root,
}

/// Fields belonging to one entry in a file.
#[derive(Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailFileEntry {
    /// Complete entry path.
    pub path: String,
    /// Display text.
    pub details: DetailMetadata,
    /// Direct comparison reasons for an included entry.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub reasons: Option<Vec<EntryChangeReason>>,
    /// Base address of a comparable current visual entry.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub before: Option<ReviewEntryAddress>,
    /// Visual views in index order, empty for other kinds.
    pub views: Vec<DetailFileView>,
    /// Complete props for a visual entry.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub props: Option<ComponentWireProps>,
    /// A current component variant's own controls, present only when they differ from the
    /// head's controls. Every other member uses the head's controls.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub controls: Option<BTreeMap<String, ComponentControl>>,
    /// A page's document key.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub document_key: Option<String>,
    /// A document's keys by scheme.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub document_keys: Option<Vec<DocumentKey>>,
    /// Ready page evidence.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub resource_evidence: Option<ViewEvidence>,
    /// Workspace fields specific to this entry.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub workspace: Option<DetailFileWorkspace>,
}

/// Per-entry workspace fields when usage lists are proven.
#[derive(Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailFileWorkspace {
    /// Whether this entry has an eligible comparison.
    pub comparison_eligible: bool,
    /// Changed components that affect this entry.
    pub related_components: Vec<RelatedComponent>,
    /// Instances with changed props.
    pub input_changes: Vec<InputChange>,
}

/// One file view with usage positions and ready comparison evidence.
#[derive(Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailFileView {
    /// Viewport axis.
    pub viewport: Viewport,
    /// Color scheme axis.
    pub color_scheme: ColorScheme,
    /// Render graph document key.
    pub document_key: String,
    /// Usage readiness and table positions.
    pub usage: DetailFileUsage,
    /// Ready review state.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub state: Option<ReviewState>,
    /// Ready ignore ids, sorted and unique.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ignored_ids: Option<Vec<String>>,
    /// Ready public comparison evidence.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub resource_evidence: Option<ViewEvidence>,
    /// Present as true when a same-path view has equal before and head document bytes.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub same_document: Option<True>,
    /// Present as true when this current view has a browser runtime.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub live: Option<True>,
}

/// Usage state and positions in each record table.
#[derive(Debug, PartialEq, Serialize, TS)]
#[serde(tag = "status", rename_all = "lowercase")]
pub enum DetailFileUsage {
    /// The first render is pending.
    Pending,
    /// Usage is unavailable.
    Unavailable,
    /// The view names each of its records by its zero-based table position.
    Ready {
        /// Instance positions by ascending order in their scope, then by key.
        instances: Vec<InstancePosition>,
        /// Slot positions in key order.
        slots: Vec<SlotPosition>,
        /// Range positions in tree order.
        ranges: Vec<RangePosition>,
    },
}
