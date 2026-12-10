//! Owned index and detail examples with every public nested record kind.
//!
//! A test here also ties the member literals of `fixture_entry_details` to the published detail
//! fixture: the product encoder must turn them into each current family of that fixture.

use std::collections::BTreeMap;

use serde_json::{Value, json};

use crate::detail_encoding::{self, FamilyOutput};
use crate::detail_records::TableInstance;
use crate::detail_usage_read::{UsageRead, ViewInstance};
use crate::fixture_entry_details;
use crate::public_detail::EntryDetail;
use crate::read_contract::ContractViolation;
use crate::readers::{self, ReadError};

const RECORDS_FAMILY: &str =
    include_str!("../../../../docs/protocol/fixtures/detail-records/family.json");
const RECORDS_DECODED: &str =
    include_str!("../../../../docs/protocol/fixtures/detail-records/decoded.json");
const RECORDS_CYCLE: &str =
    include_str!("../../../../docs/protocol/fixtures/detail-records/cycle.json");
const RECORDS_OUTSIDE_TABLE: &str =
    include_str!("../../../../docs/protocol/fixtures/detail-records/outside-table.json");

pub(super) fn index() -> Value {
    let mut value: Value = serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    value["live"] = json!({"generation":"f6".repeat(32)});
    value
}

fn published_details() -> Value {
    serde_json::from_str(include_str!(
        "../../../../docs/protocol/fixtures/entry-details.json"
    ))
    .unwrap()
}

/// The current members of the published fixture, by path.
pub(crate) fn current_details() -> BTreeMap<String, EntryDetail> {
    fixture_entry_details::current()
        .into_iter()
        .map(|detail| (detail.entry.path.clone(), detail))
        .collect()
}

/// A record table with each record kind, each optional record field and each owner kind.
fn records() -> Value {
    json!({"instances":[{"id":"action","componentId":"components/action",
        "owner":{"kind":"entry"},"props":{"label":["string","Go"]}}],
        "slots":[{"instance":0,"name":"icon","owner":{"kind":"instance","instance":0},"sourceSlot":1},
            {"instance":0,"name":"label","owner":{"kind":"entry"}}],
        "ranges":[{"id":"r-0","target":{"kind":"instance","instance":0}},
            {"id":"r-1","target":{"kind":"slot","slot":0},"parentId":"r-0"}]})
}

pub(super) fn details() -> Vec<Value> {
    let mut value = published_details();
    let home = &mut value["current"]["product/browse/home"];
    home["records"] = records();
    for view in home["entries"][0]["views"].as_array_mut().unwrap() {
        view["usage"] = json!({"status":"ready","instances":[0],"slots":[0],"ranges":[0,1]});
        view["resourceEvidence"] = json!({"rules":[{"stylesheet":"styles/action.css",
            "selector":".action","status":"matched","owner":{"kind":"component","path":"components/action"}}],
            "resources":[{"path":"assets/icon.svg","owner":{"kind":"entry"}}]});
    }
    home["entries"][0]["reasons"] =
        json!([{"kind":"dependency","path":"styles/action.css"},{"kind":"material"}]);
    home["entries"][0]["workspace"]["relatedComponents"] =
        json!([{"path":"components/action","title":"Action"}]);
    home["entries"][0]["workspace"]["inputChanges"] = json!([{"instanceId":"action","title":"Action",
        "viewport":"mobile","colorScheme":"light","variantPath":"components/action/default",
        "before":{"label":["string","Go"]},"after":{"label":["string","Continue"]}}]);
    let action = &mut value["current"]["components/action"];
    action["propSchema"] = json!({"type":"object","additionalProperties":false,
        "required":["label"],"properties":{"label":{"type":"string","title":"Label"},
        "disabled":{"type":"boolean"},"count":{"type":"integer","minimum":0,"maximum":10,"multipleOf":2},
        "tone":{"oneOf":[{"const":"calm","title":"Calm"},{"const":"loud"}]}}});
    action["controls"] = json!({"label":{"kind":"text","label":"Label","maxLength":20},
        "disabled":{"kind":"boolean","description":"Turn the action off"},
        "count":{"kind":"number","minimum":0,"maximum":10,"step":2},
        "tone":{"kind":"select","options":[{"label":"Calm","value":"calm"},{"label":"loud","value":"loud"}]}});
    action["controlOrder"] = json!(["label", "disabled", "count", "tone"]);
    let row = json!({"entryPath":"product/browse/home","entryKind":"screen","title":"Home",
        "viewport":"mobile","colorScheme":"light","instanceKey":"a1".repeat(32),
        "direct":true,"removed":false,"comparisonEligible":true,"instances":1,"views":2});
    action["usedBy"] = json!([row]);
    action["affected"] = json!([row]);
    ["current", "removed"]
        .into_iter()
        .flat_map(|kind| value[kind].as_object().unwrap().values().cloned())
        .collect()
}

pub(super) fn detail(path: &str) -> Value {
    details()
        .into_iter()
        .find(|value| value["path"] == path)
        .unwrap()
}

pub(super) fn invalid_usage_row_fields() -> [(&'static str, Value); 3] {
    [
        ("instanceKey", json!("invalid")),
        ("instances", json!(0)),
        ("views", json!(0)),
    ]
}

pub(super) fn extend(value: &mut Value) {
    match value {
        Value::Array(items) => items.iter_mut().for_each(extend),
        Value::Object(record) => {
            for (key, child) in record.iter_mut() {
                if matches!(key.as_str(), "props" | "propSchema" | "before" | "after") {
                    continue;
                }
                if key == "controls" {
                    for control in child.as_object_mut().unwrap().values_mut() {
                        extend(control);
                    }
                } else {
                    extend(child);
                }
            }
            record.insert("later".into(), json!(1));
        }
        _ => {}
    }
}

/// A read view's usage as JSON, in the decoded shape of the shared fixture.
fn decoded_usage(usage: UsageRead<'_>) -> Value {
    match usage {
        UsageRead::Pending => json!({"status": "pending"}),
        UsageRead::Unavailable => json!({"status": "unavailable"}),
        UsageRead::Ready {
            instances,
            slots,
            ranges,
        } => {
            let instances: Vec<_> = instances.iter().map(decoded_instance).collect();
            json!({"status": "ready", "instances": instances, "slots": slots, "ranges": ranges})
        }
    }
}

/// One instance of a read view: every field of its table record, and the order of the view.
fn decoded_instance(instance: &ViewInstance<'_>) -> Value {
    let TableInstance {
        key,
        id,
        component_id,
        owner,
        slot_key,
        props,
        props_key,
    } = instance.record;
    let mut value = json!({"key": key, "id": id, "componentId": component_id, "owner": owner,
        "order": instance.order, "props": props, "propsKey": props_key});
    if let Some(slot_key) = slot_key {
        value["slotKey"] = json!(slot_key);
    }
    value
}

#[test]
fn positional_records_decode_into_every_field_of_the_shared_fixture() {
    let expected: Value = serde_json::from_str(RECORDS_DECODED).unwrap();
    let strict = readers::detail(RECORDS_FAMILY).unwrap();
    let lenient = readers::detail_lenient(RECORDS_FAMILY).unwrap();
    for file in [&strict, &lenient] {
        let first = file.entries().next().unwrap().views().next().unwrap();
        let UsageRead::Ready { instances, .. } = first.usage() else {
            panic!("expected ready usage");
        };
        assert_eq!(
            instances
                .iter()
                .map(|instance| (instance.record.id.as_str(), instance.order))
                .collect::<Vec<_>>(),
            [("outer", 0), ("first", 0), ("last", 2), ("inner", 1)],
            "the scope's keys sort as first, last, inner"
        );
        let entries: Vec<_> = file
            .entries()
            .map(|entry| {
                let views: Vec<_> = entry
                    .views()
                    .map(|view| {
                        json!({"viewport":view.viewport(),"colorScheme":view.color_scheme(),
                            "usage":decoded_usage(view.usage())})
                    })
                    .collect();
                json!({"path":entry.path(),"views":views})
            })
            .collect();
        assert_eq!(json!({ "entries": entries }), expected);
    }

    let wire: Value = serde_json::from_str(RECORDS_FAMILY).unwrap();
    let mut failures = Vec::new();
    for pointer in [
        "/entries/0/views/0/usage/ranges/0",
        "/records/ranges/4/target/slot",
        "/records/slots/1/instance",
    ] {
        let mut file = wire.clone();
        let position = file.pointer_mut(pointer).unwrap();
        assert_eq!(*position, json!(0), "{pointer}");
        *position = json!("position-spelling");
        let template = file.to_string();
        for spelling in ["0.0", "0e0", "-0"] {
            let text = template.replace(r#""position-spelling""#, spelling);
            let results = [
                readers::detail(&text).map(|file| file == strict),
                readers::detail_lenient(&text).map(|file| file == lenient),
            ];
            if !matches!(results, [Ok(true), Ok(true)]) {
                failures.push(format!("{pointer} = {spelling}: {results:?}"));
            }
        }
    }
    assert!(
        failures.is_empty(),
        "position spellings must read as 0 in detail and detail_lenient:\n{}",
        failures.join("\n")
    );
}

#[test]
fn positional_records_stop_on_a_cycle_and_on_a_position_outside_the_table() {
    for (text, violation) in [
        (RECORDS_CYCLE, ContractViolation::UsageCycle),
        (RECORDS_OUTSIDE_TABLE, ContractViolation::UsageReference),
    ] {
        let result = readers::detail_lenient(text);
        assert!(
            matches!(&result, Err(ReadError::Contract { message, .. }) if *message == violation),
            "{violation:?}: {result:?}"
        );
    }
}

#[test]
fn fixture_literals_are_the_current_members_and_encode_to_their_published_families() {
    let published = published_details();
    let families: Vec<_> = published["current"]
        .as_object()
        .unwrap()
        .values()
        .map(|family| (family, readers::detail(&family.to_string()).unwrap()))
        .collect();
    let mut member_paths: Vec<_> = families
        .iter()
        .flat_map(|(_, file)| file.entries().map(|entry| entry.path().to_owned()))
        .collect();
    let mut literal_paths: Vec<_> = fixture_entry_details::current()
        .into_iter()
        .map(|literal| literal.entry.path)
        .collect();
    member_paths.sort_unstable();
    literal_paths.sort_unstable();
    assert_eq!(member_paths, literal_paths, "member paths");
    let literals = current_details();
    for (family, file) in &families {
        let members: Vec<_> = file
            .entries()
            .map(|entry| &literals[entry.path()])
            .collect();
        let encoded = detail_encoding::family(&members, FamilyOutput::Build, &|_| {}).unwrap();
        let wire: Value = serde_json::from_slice(&encoded.bytes).unwrap();
        assert_eq!(&wire, *family, "{}: family", file.path());
        for member in members {
            assert_eq!(
                member.detail_id, encoded.detail_id,
                "{}: detail id",
                member.entry.path
            );
        }
    }
}
