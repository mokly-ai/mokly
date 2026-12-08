//! In-memory family members and usage records with real keys for the family file tests.

use mokly_model::axes::{ColorScheme, EntryKind, Viewport};
use mokly_model::detail_usage_read::{UsageRead, ViewInstance};
use mokly_model::public_detail::{DetailView, EntryDetail};
use mokly_model::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget, ComponentSlotRecord, ComponentSourceLocation,
};
use mokly_model::wire_props::ComponentWireProps;
use mokly_model::{material, wire_decode};
use serde_json::json;

pub(crate) fn screen(path: &str) -> EntryDetail {
    serde_json::from_value(json!({
        "schemaVersion": 5,
        "identity": {"id": "a".repeat(64), "title": "Mokly"},
        "revision": 17,
        "detailId": "0".repeat(64),
        "entry": {"path": path, "kind": "screen"},
        "details": {"description": "", "relatedDocs": []},
        "propSchema": {"type": "object", "additionalProperties": false},
        "controls": {},
        "controlOrder": [],
        "props": {},
        "views": []
    }))
    .unwrap()
}

pub(crate) fn component(path: &str, owns_schema: bool) -> EntryDetail {
    let mut detail = screen(path);
    detail.entry.kind = EntryKind::Component;
    if !owns_schema {
        detail.prop_schema = None;
        detail.controls = None;
        detail.control_order = None;
    }
    detail
}

pub(crate) fn view(
    viewport: Viewport,
    color_scheme: ColorScheme,
    usage: &CatalogueUsage,
) -> DetailView {
    DetailView {
        viewport,
        color_scheme,
        document_key: "d".repeat(64),
        usage: usage.clone(),
        state: None,
        ignored_ids: None,
        resource_evidence: None,
        same_document: None,
    }
}

/// The owned records of a read view, in the in-memory shape.
pub(crate) fn owned(usage: UsageRead<'_>) -> CatalogueUsage {
    match usage {
        UsageRead::Pending => CatalogueUsage::Pending,
        UsageRead::Unavailable => CatalogueUsage::Unavailable,
        UsageRead::Ready {
            instances,
            slots,
            ranges,
        } => CatalogueUsage::Ready {
            instances: instances.iter().map(ViewInstance::to_record).collect(),
            slots: slots.into_iter().cloned().collect(),
            ranges: ranges.into_iter().cloned().collect(),
        },
    }
}

/// The four views of the round-trip family: two parent views that only `source` sets apart,
/// a parent view that names fewer records, and a variant view whose button has other props
/// and whose slot siblings swap their order. Each list is in key order: button, label, dot,
/// star.
pub(crate) fn family_usage() -> [CatalogueUsage; 4] {
    let entry = ComponentInputOwner::Entry;
    let button_key = material::instance_key(&entry, None, "button");
    let icon_key = material::slot_key(&button_key, "icon");
    let in_button = ComponentInputOwner::Instance {
        instance_key: button_key.clone(),
    };
    let record = |id: &str, component: &str, owner: &ComponentInputOwner, slot, props| {
        let props: ComponentWireProps = serde_json::from_value(props).unwrap();
        ComponentInstanceRecord {
            key: material::instance_key(owner, slot, id),
            id: id.into(),
            component_id: component.into(),
            owner: owner.clone(),
            slot_key: slot.map(str::to_owned),
            order: 0,
            props_key: material::props_key(&wire_decode::decode(&props).unwrap()),
            props,
            source: None,
        }
    };
    let open = record(
        "button",
        "button",
        &entry,
        None,
        json!({"label":["string","Open"]}),
    );
    let close = record(
        "button",
        "button",
        &entry,
        None,
        json!({"label":["string","Close"]}),
    );
    let label = record("label", "text", &in_button, None, json!({}));
    let icon = Some(icon_key.as_str());
    let star = record(
        "star",
        "icon",
        &entry,
        icon,
        json!({"name":["string","star"]}),
    );
    let dot = record(
        "dot",
        "icon",
        &entry,
        icon,
        json!({"name":["string","dot"]}),
    );
    let slot = ComponentSlotRecord {
        key: icon_key.clone(),
        instance_key: button_key,
        name: "icon".into(),
        owner: entry,
        source_slot_key: None,
    };
    let range = |id: u8, target, parent: Option<u8>| ComponentRangeRecord {
        id: format!("r-{id}"),
        target,
        parent_id: parent.map(|parent| format!("r-{parent}")),
    };
    let at = |record: &ComponentInstanceRecord| ComponentRangeTarget::Instance {
        instance_key: record.key.clone(),
    };
    let head = vec![
        range(0, ComponentRangeTarget::Root, None),
        range(1, at(&open), Some(0)),
        range(2, at(&label), Some(1)),
    ];
    let in_slot = |first, second| {
        let mut ranges = head.clone();
        let slot_key = icon_key.clone();
        ranges.push(range(3, ComponentRangeTarget::Slot { slot_key }, Some(1)));
        ranges.extend([range(4, first, Some(3)), range(5, second, Some(3))]);
        ranges
    };
    let sourced = ComponentInstanceRecord {
        source: Some(ComponentSourceLocation {
            path: "specs/card.html".into(),
            line: 3,
            column: 5,
        }),
        ..open.clone()
    };
    let ordered = |record: &ComponentInstanceRecord, order| ComponentInstanceRecord {
        order,
        ..record.clone()
    };
    let ready = |instances, slots, ranges| CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    };
    let parent = vec![label.clone(), ordered(&dot, 1), star.clone()];
    let slots = vec![slot];
    [
        ready(
            [vec![sourced], parent.clone()].concat(),
            slots.clone(),
            in_slot(at(&star), at(&dot)),
        ),
        ready(
            [vec![open.clone()], parent].concat(),
            slots.clone(),
            in_slot(at(&star), at(&dot)),
        ),
        ready(vec![open, label.clone()], vec![], head.clone()),
        ready(
            vec![close, label, dot.clone(), ordered(&star, 1)],
            slots,
            in_slot(at(&dot), at(&star)),
        ),
    ]
}

/// The usage with no invocation source, which a detail file never carries.
pub(crate) fn without_source(usage: &CatalogueUsage) -> CatalogueUsage {
    let mut usage = usage.clone();
    if let CatalogueUsage::Ready { instances, .. } = &mut usage {
        for instance in instances {
            instance.source = None;
        }
    }
    usage
}
