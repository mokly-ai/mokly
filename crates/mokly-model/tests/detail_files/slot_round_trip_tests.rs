//! A forwarded slot and a slot that an instance supplies keep their source slot and owner
//! through a family file.

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::detail_encoding::{FamilyOutput, family};
use mokly_model::detail_usage_read::UsageRead;
use mokly_model::readers;
use mokly_model::usage::{
    CatalogueUsage, ComponentInputOwner, ComponentInstanceRecord, ComponentRangeRecord,
    ComponentRangeTarget, ComponentSlotRecord,
};
use mokly_model::wire_props::ComponentWireProps;
use mokly_model::{material, wire_decode};
use serde_json::json;

use super::family::{screen, view};

/// One screen view. The entry renders `card` and supplies its `body` slot. The template of
/// `card` renders `panel` and `button`. It forwards `body` into the `content` slot of `panel`,
/// which keeps the entry as its owner, and it supplies the `icon` slot of `button` itself.
/// Instances and slots are in key order, and ranges in tree order.
fn forwarding_usage() -> CatalogueUsage {
    let entry = ComponentInputOwner::Entry;
    let instance = |id: &str, owner: &ComponentInputOwner, order| {
        let props: ComponentWireProps = serde_json::from_value(json!({})).unwrap();
        ComponentInstanceRecord {
            key: material::instance_key(owner, None, id),
            id: id.into(),
            component_id: id.into(),
            owner: owner.clone(),
            slot_key: None,
            order,
            props_key: material::props_key(&wire_decode::decode(&props).unwrap()),
            props,
            source: None,
        }
    };
    let card = instance("card", &entry, 0);
    let in_card = ComponentInputOwner::Instance {
        instance_key: card.key.clone(),
    };
    let panel = instance("panel", &in_card, 0);
    let button = instance("button", &in_card, 1);
    let slot = |receiver: &ComponentInstanceRecord,
                name: &str,
                owner: &ComponentInputOwner,
                source: Option<&ComponentSlotRecord>| ComponentSlotRecord {
        key: material::slot_key(&receiver.key, name),
        instance_key: receiver.key.clone(),
        name: name.into(),
        owner: owner.clone(),
        source_slot_key: source.map(|source| source.key.clone()),
    };
    let body = slot(&card, "body", &entry, None);
    let content = slot(&panel, "content", &entry, Some(&body));
    let icon = slot(&button, "icon", &in_card, None);
    let range = |id: u8, target, parent: Option<u8>| ComponentRangeRecord {
        id: format!("r-{id}"),
        target,
        parent_id: parent.map(|parent| format!("r-{parent}")),
    };
    let at = |record: &ComponentInstanceRecord| ComponentRangeTarget::Instance {
        instance_key: record.key.clone(),
    };
    let into = |slot: &ComponentSlotRecord| ComponentRangeTarget::Slot {
        slot_key: slot.key.clone(),
    };
    let ranges = vec![
        range(0, at(&card), None),
        range(1, at(&panel), Some(0)),
        range(2, into(&content), Some(1)),
        range(3, at(&button), Some(0)),
        range(4, into(&icon), Some(3)),
    ];
    let mut instances = vec![card, panel, button];
    instances.sort_by(|left, right| left.key.cmp(&right.key));
    let mut slots = vec![body, content, icon];
    slots.sort_by(|left, right| left.key.cmp(&right.key));
    CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    }
}

#[test]
fn a_forwarded_slot_and_a_slot_that_an_instance_supplies_keep_their_source_and_owner() {
    let card = material::instance_key(&ComponentInputOwner::Entry, None, "card");
    let body = material::slot_key(&card, "body");
    let in_card = ComponentInputOwner::Instance { instance_key: card };
    let mut detail = screen("settings");
    detail.views = vec![view(
        Viewport::Mobile,
        ColorScheme::Light,
        &forwarding_usage(),
    )];
    let encoded = family(&[&detail], FamilyOutput::Build, &|_| {}).unwrap();
    let text = std::str::from_utf8(&encoded.bytes).unwrap();
    for file in [
        readers::detail(text).unwrap(),
        readers::detail_lenient(text).unwrap(),
    ] {
        let entry = file.entries().next().unwrap();
        let UsageRead::Ready { slots, .. } = entry.views().next().unwrap().usage() else {
            panic!("the view usage is ready");
        };
        let mut decoded: Vec<_> = slots
            .iter()
            .map(|slot| {
                (
                    slot.name.as_str(),
                    &slot.owner,
                    slot.source_slot_key.as_deref(),
                )
            })
            .collect();
        decoded.sort_by_key(|&(name, ..)| name);
        assert_eq!(
            decoded,
            [
                ("body", &ComponentInputOwner::Entry, None),
                ("content", &ComponentInputOwner::Entry, Some(body.as_str())),
                ("icon", &in_card, None),
            ],
            "each slot's name, decoded owner and decoded source slot"
        );
    }
}
