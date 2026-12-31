//! In-memory entry details, their public parts, and the live descriptor v3 contract.

use std::collections::BTreeMap;
use std::num::NonZeroU16;

use serde::{Deserialize, Serialize};
use ts_rs::TS;

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::controls::ComponentControl;
use crate::evidence::ViewEvidence;
use crate::prop_schema::PropSchema;
use crate::public_index::True;
use crate::public_metadata::CatalogueIdentity;
use crate::review::{EntryChangeReason, ReviewEntryAddress, ReviewState};
use crate::usage::CatalogueUsage;
use crate::wire_props::ComponentWireProps;

/// Entry identity repeated by its detail.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailEntry {
    /// Complete entry path.
    pub path: String,
    /// Entry kind.
    pub kind: EntryKind,
    /// Required on a removed entry detail.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub snapshot_id: Option<String>,
}

/// Display text for one entry.
#[derive(Clone, Debug, Default, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailMetadata {
    /// Description text.
    pub description: String,
}

/// Document input hash for one scheme.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DocumentKey {
    /// Color scheme axis.
    pub color_scheme: ColorScheme,
    /// Render graph document input hash.
    pub document_key: String,
}

/// One view's usage and public comparison evidence.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct DetailView {
    /// Viewport axis.
    pub viewport: Viewport,
    /// Color scheme axis.
    pub color_scheme: ColorScheme,
    /// Render graph document input hash.
    pub document_key: String,
    /// Usage readiness, never absent.
    pub usage: CatalogueUsage,
    /// Review state of the view, present exactly with `resource_evidence`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub state: Option<ReviewState>,
    /// Paired ignore ids, sorted and unique, present exactly with `resource_evidence`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub ignored_ids: Option<Vec<String>>,
    /// Present exactly when comparison evidence is ready.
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

/// One group of current or affected uses of a component.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct UsageRow {
    /// Consuming screen or component entry path.
    pub entry_path: String,
    /// Consuming kind.
    pub entry_kind: VisualKind,
    /// Consuming entry title.
    pub title: String,
    /// Viewport of the first use.
    pub viewport: Viewport,
    /// Color scheme of the first use.
    pub color_scheme: ColorScheme,
    /// Scoped instance key of the first use.
    pub instance_key: String,
    /// Whether any use is direct.
    pub direct: bool,
    /// Whether the consumer is historical.
    pub removed: bool,
    /// Whether the row opens a consumer that can be compared.
    pub comparison_eligible: bool,
    /// Number of distinct instance keys in the group.
    pub instances: u32,
    /// Number of distinct viewport and color scheme pairs in the group.
    pub views: u32,
}

/// Kinds with component usage and viewport views.
#[derive(Clone, Copy, Debug, Eq, Ord, PartialEq, PartialOrd, Deserialize, Serialize, TS)]
#[serde(rename_all = "lowercase")]
pub enum VisualKind {
    /// Screen entry.
    Screen,
    /// Component entry.
    Component,
}

/// One instance whose complete props differ.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct InputChange {
    /// Effective instance id.
    pub instance_id: String,
    /// Component title.
    pub title: String,
    /// Viewport axis.
    pub viewport: Viewport,
    /// Scheme axis.
    pub color_scheme: ColorScheme,
    /// Variant entry context, when present.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub variant_path: Option<String>,
    /// Base complete props.
    pub before: ComponentWireProps,
    /// Current complete props.
    pub after: ComponentWireProps,
}

/// Comparison and component workspace lists.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    /// Whether this entry has an eligible comparison.
    pub comparison_eligible: bool,
    /// Current consumer rows.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub used_by: Option<Vec<UsageRow>>,
    /// Affected consumer rows.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub affected: Option<Vec<UsageRow>>,
    /// Changed components affecting this entry.
    pub related_components: Vec<RelatedComponent>,
    /// Instances with changed data props.
    pub input_changes: Vec<InputChange>,
}

/// Changed component reference.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct RelatedComponent {
    /// Current component path.
    pub path: String,
    /// Component title.
    pub title: String,
}

/// The in-memory detail of one entry, current or historical, that the producers build and the
/// encoder writes.
#[derive(Clone, Debug, PartialEq, Serialize, TS)]
#[serde(rename_all = "camelCase")]
pub struct EntryDetail {
    /// Must equal 6. Readers gate it first.
    #[ts(type = "6")]
    pub schema_version: u32,
    /// Catalogue identity equal to the installed index.
    pub identity: CatalogueIdentity,
    /// Content id of this detail.
    pub detail_id: String,
    /// Current entries only, equal to the index.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub revision: Option<u64>,
    /// Entry identity and optional historical snapshot.
    pub entry: DetailEntry,
    /// Display text for this entry.
    pub details: DetailMetadata,
    /// Direct reasons in the review v8 shape, present for ready included entries of every kind.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub reasons: Option<Vec<EntryChangeReason>>,
    /// Base side address of a ready current screen or component that has one.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub before: Option<ReviewEntryAddress>,
    /// Empty for pages, documents, and use cases.
    pub views: Vec<DetailView>,
    /// Complete tagged props for each visual entry, including variants.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub props: Option<ComponentWireProps>,
    /// Schema owned by a screen, component parent, or historical visual entry.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub prop_schema: Option<PropSchema>,
    /// Editable controls of the entry that carries the schema, or a current component
    /// variant's own controls when they differ from its parent's.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub controls: Option<BTreeMap<String, ComponentControl>>,
    /// Every editable key in declaration order, with its controls.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub control_order: Option<Vec<String>>,
    /// A page's one document input hash.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub document_key: Option<String>,
    /// A Markdown document's input hash for each scheme.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub document_keys: Option<Vec<DocumentKey>>,
    /// Page evidence, present when ready.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub resource_evidence: Option<ViewEvidence>,
    /// Screen and component workspace lists.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub workspace: Option<Workspace>,
}

/// Private local-Serve render capability.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct RenderCapability {
    /// Exactly /mokly-viewer/components/render.
    #[ts(type = "`/${typeof VIEWER_DIRECTORY}/components/render`")]
    pub url: String,
    /// Opaque secret render token.
    pub token: String,
    /// Whether a request takes edits of instances inside the view. An earlier Serve
    /// leaves the field out and rejects such a request.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub instances: Option<bool>,
}

/// Serve render capability fenced by generation.
#[derive(Clone, Debug, PartialEq, Deserialize, Serialize, TS)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct LiveDescriptorV3 {
    /// Must equal 3; readers gate it first.
    #[ts(type = "3")]
    pub schema_version: u32,
    /// Equal to the installed index live generation.
    pub generation: String,
    /// The separately bound loopback port for live frames, when available.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[ts(optional)]
    pub live_port: Option<NonZeroU16>,
    /// Private render capability.
    pub render: RenderCapability,
}
