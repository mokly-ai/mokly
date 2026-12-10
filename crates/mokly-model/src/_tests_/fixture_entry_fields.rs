//! The shared defaults of the fixture's current members: one constructor for each member
//! kind, and the views, evidence, workspace and schema that the members share.

use std::collections::BTreeMap;

use crate::axes::{ColorScheme, EntryKind, Viewport};
use crate::evidence::{EvidenceOwner, RuleEvidence, RuleStatus, ViewEvidence};
use crate::prop_schema::{JsonType, PropSchema, Types};
use crate::public_detail::{DetailEntry, DetailMetadata, DetailView, EntryDetail, Workspace};
use crate::public_metadata::CatalogueIdentity;
use crate::review::{ReviewEntryAddress, ReviewState};
use crate::usage::{CatalogueUsage, ComponentRangeRecord};
use crate::versions::ENTRY_DETAIL;
use crate::wire_props::{ComponentWireProps, ComponentWireValue, StringTag};

/// A current member of the fixture catalogue with no optional field.
pub(super) fn member(
    path: &str,
    kind: EntryKind,
    detail_id: &str,
    description: &str,
) -> EntryDetail {
    EntryDetail {
        schema_version: ENTRY_DETAIL,
        identity: CatalogueIdentity {
            id: "05a4e44bb289d272f72d0b0b11816b9e756912791b577bcd97a2d90479b8e484".into(),
            title: "Mokly".into(),
        },
        detail_id: detail_id.into(),
        revision: Some(0),
        entry: DetailEntry {
            path: path.into(),
            kind,
            snapshot_id: None,
        },
        details: DetailMetadata {
            description: description.into(),
            rationale: None,
            related_docs: vec![],
        },
        reasons: None,
        before: None,
        views: vec![],
        props: None,
        prop_schema: None,
        controls: None,
        control_order: None,
        document_key: None,
        document_keys: None,
        resource_evidence: None,
        workspace: None,
    }
}

/// A screen member with no props. Each screen member owns the head schema and usage lists.
pub(super) fn screen(
    detail_id: &str,
    path: &str,
    title: &str,
    description: &str,
    comparison_eligible: bool,
    views: [DetailView; 2],
) -> EntryDetail {
    EntryDetail {
        before: Some(ReviewEntryAddress {
            path: path.into(),
            title: title.into(),
            props: Some(ComponentWireProps::new()),
            supplied_slots: None,
        }),
        props: Some(ComponentWireProps::new()),
        prop_schema: Some(object_schema()),
        controls: Some(BTreeMap::new()),
        control_order: Some(vec![]),
        views: views.into(),
        workspace: Some(workspace(comparison_eligible, true)),
        ..member(path, EntryKind::Screen, detail_id, description)
    }
}

/// A member of `components/action` whose `label` prop holds `label`. Only the parent owns the
/// head schema and usage lists.
pub(super) fn component(
    detail_id: &str,
    path: &str,
    title: &str,
    label: &str,
    views: [DetailView; 2],
) -> EntryDetail {
    let props = BTreeMap::from([(
        "label".to_owned(),
        ComponentWireValue::String(StringTag::Value, label.into()),
    )]);
    EntryDetail {
        before: Some(ReviewEntryAddress {
            path: path.into(),
            title: title.into(),
            props: Some(props.clone()),
            supplied_slots: Some(vec![]),
        }),
        props: Some(props),
        views: views.into(),
        workspace: Some(workspace(false, false)),
        ..member(path, EntryKind::Component, detail_id, "The primary action.")
    }
}

/// The light mobile and desktop views of a member: unchanged, with no ignore id, empty
/// evidence, and ready usage that holds only the regions `ranges`.
pub(super) fn views(
    ranges: &[ComponentRangeRecord],
    mobile: &str,
    desktop: &str,
) -> [DetailView; 2] {
    [(Viewport::Mobile, mobile), (Viewport::Desktop, desktop)].map(|(viewport, document_key)| {
        DetailView {
            viewport,
            color_scheme: ColorScheme::Light,
            document_key: document_key.into(),
            usage: CatalogueUsage::Ready {
                instances: vec![],
                slots: vec![],
                ranges: ranges.to_vec(),
            },
            state: Some(ReviewState::Unchanged),
            ignored_ids: Some(vec![]),
            resource_evidence: Some(ViewEvidence {
                rules: vec![],
                resources: vec![],
            }),
            same_document: None,
        }
    })
}

/// Evidence of one whole stylesheet that the entry owns and that matches no node.
pub(super) fn excluded(stylesheet: &str) -> ViewEvidence {
    ViewEvidence {
        rules: vec![RuleEvidence {
            stylesheet: stylesheet.into(),
            selector: String::new(),
            status: RuleStatus::Excluded,
            owner: EvidenceOwner::Entry,
        }],
        resources: vec![],
    }
}

/// A workspace with no related component and no input change. A member that owns the head
/// usage lists holds them, both empty.
pub(super) fn workspace(comparison_eligible: bool, owns_usage_lists: bool) -> Workspace {
    let lists = owns_usage_lists.then(Vec::new);
    Workspace {
        comparison_eligible,
        used_by: lists.clone(),
        affected: lists,
        related_components: vec![],
        input_changes: vec![],
    }
}

/// A closed object schema with no property.
fn object_schema() -> PropSchema {
    PropSchema {
        types: Some(Types::Single(JsonType::Object)),
        additional_properties: Some(false),
        ..PropSchema::default()
    }
}

/// The schema of `components/action`: one required string prop, `label`.
pub(super) fn label_schema() -> PropSchema {
    let label = PropSchema {
        types: Some(Types::Single(JsonType::String)),
        title: Some("Label".into()),
        ..PropSchema::default()
    };
    PropSchema {
        properties: Some(BTreeMap::from([("label".into(), label)])),
        required: Some(vec!["label".into()]),
        ..object_schema()
    }
}
