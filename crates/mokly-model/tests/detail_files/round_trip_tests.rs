//! A family file names each record by position, and both readers decode every view's records.

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::canonical;
use mokly_model::detail_encoding::{EncodeError, FamilyOutput, family};
use mokly_model::public_detail::{EntryDetail, Workspace};
use mokly_model::public_index::True;
use mokly_model::read_contract::ContractViolation;
use mokly_model::readers::{self, ReadError};
use mokly_model::review::{EntryChangeReason, ReviewState};
use mokly_model::usage::CatalogueUsage;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use super::family::{component, family_usage, view};
use super::read_checks::{assert_reads_as, expected_read, table_records};

#[test]
fn family_table_keeps_distinct_records_and_expands_every_view_in_order() {
    let usage = family_usage();
    let [shared, unsourced, differing, variant_usage] = usage.clone();
    let mut parent = component("card", true);
    let mut variant = component("card/compact", false);
    parent.views = vec![
        view(Viewport::Mobile, ColorScheme::Light, &shared),
        view(Viewport::Mobile, ColorScheme::Dark, &unsourced),
        view(Viewport::Desktop, ColorScheme::Light, &differing),
    ];
    variant.views = vec![view(Viewport::Mobile, ColorScheme::Light, &variant_usage)];
    distinguish(&mut parent, &mut variant);
    let encoded = family(&[&parent, &variant], FamilyOutput::Build, &|_| {}).unwrap();
    let text = std::str::from_utf8(&encoded.bytes).unwrap();
    let wire: Value = serde_json::from_str(text).unwrap();
    let entry = |id: &str, component: &str, owner: Value, props: Value| json!({"id":id,"componentId":component,"owner":owner,"props":props});
    let mut star = entry(
        "star",
        "icon",
        json!({"kind":"entry"}),
        json!({"name":["string","star"]}),
    );
    star["slot"] = json!(0);
    let mut dot = entry(
        "dot",
        "icon",
        json!({"kind":"entry"}),
        json!({"name":["string","dot"]}),
    );
    dot["slot"] = json!(0);
    let range =
        |id: &str, target: Value, parent: &str| json!({"id":id,"target":target,"parentId":parent});
    assert_eq!(
        wire["records"],
        json!({
            "instances":[
                entry("button", "button", json!({"kind":"entry"}), json!({"label":["string","Open"]})),
                entry("label", "text", json!({"kind":"instance","instance":0}), json!({})),
                star,
                dot,
                entry("button", "button", json!({"kind":"entry"}), json!({"label":["string","Close"]}))],
            "slots":[{"instance":0,"name":"icon","owner":{"kind":"entry"}}],
            "ranges":[
                {"id":"r-0","target":{"kind":"root"}},
                range("r-1", json!({"kind":"instance","instance":0}), "r-0"),
                range("r-2", json!({"kind":"instance","instance":1}), "r-1"),
                range("r-3", json!({"kind":"slot","slot":0}), "r-1"),
                range("r-4", json!({"kind":"instance","instance":2}), "r-3"),
                range("r-5", json!({"kind":"instance","instance":3}), "r-3"),
                range("r-4", json!({"kind":"instance","instance":3}), "r-3"),
                range("r-5", json!({"kind":"instance","instance":2}), "r-3")]})
    );
    let positions: Vec<_> = (0..3)
        .map(|view| wire["entries"][0]["views"][view]["usage"].clone())
        .chain([wire["entries"][1]["views"][0]["usage"].clone()])
        .collect();
    assert_eq!(
        positions,
        [
            json!({"status":"ready","instances":[0,1,2,3],"slots":[0],"ranges":[0,1,2,3,4,5]}),
            json!({"status":"ready","instances":[0,1,2,3],"slots":[0],"ranges":[0,1,2,3,4,5]}),
            json!({"status":"ready","instances":[0,1],"slots":[],"ranges":[0,1,2]}),
            json!({"status":"ready","instances":[4,1,3,2],"slots":[0],"ranges":[0,1,2,3,6,7]}),
        ]
    );
    assert_eq!(encoded.detail_id, canonical::detail_id(&wire).unwrap());
    parent.detail_id.clone_from(&encoded.detail_id);
    variant.detail_id.clone_from(&encoded.detail_id);
    let records = usage.each_ref().map(table_records);
    let expected: Vec<_> = usage
        .iter()
        .zip(&records)
        .map(|(usage, records)| expected_read(usage, records))
        .collect();
    for read in [
        readers::detail(text).unwrap(),
        readers::detail_lenient(text).unwrap(),
    ] {
        assert_eq!(read.detail_id(), encoded.detail_id);
        assert_eq!(read.revision(), Some(17));
        let entries: Vec<_> = read.entries().collect();
        assert_eq!(
            entries
                .iter()
                .map(|entry| (entry.path(), entry.props(), entry.prop_schema().is_some()))
                .collect::<Vec<_>>(),
            [
                ("card", parent.props.as_ref(), true),
                ("card/compact", variant.props.as_ref(), false)
            ]
        );
        let decoded: Vec<_> = entries
            .iter()
            .flat_map(|entry| entry.views())
            .map(|view| view.usage())
            .collect();
        assert_eq!(decoded, expected);
        assert_reads_as(&read, &[&parent, &variant]);
    }
    let mut invalid = wire;
    invalid["entries"][1]["views"][0]["usage"]["instances"][1] = json!(5);
    for result in [
        readers::detail(&invalid.to_string()),
        readers::detail_lenient(&invalid.to_string()),
    ] {
        assert!(matches!(
            result,
            Err(ReadError::Contract {
                message: ContractViolation::UsageReference,
                ..
            })
        ));
    }
}

#[test]
fn a_reference_to_a_key_that_no_family_record_holds_is_not_encoded() {
    let [shared, ..] = family_usage();
    let CatalogueUsage::Ready {
        mut instances,
        slots,
        ranges,
    } = shared
    else {
        panic!("the family usage is ready");
    };
    instances.retain(|instance| instance.id != "button");
    let mut parent = component("card", true);
    let usage = CatalogueUsage::Ready {
        instances,
        slots,
        ranges,
    };
    parent.views = vec![view(Viewport::Mobile, ColorScheme::Light, &usage)];
    let result = family(&[&parent], FamilyOutput::Build, &|_| {});
    assert!(
        matches!(
            &result,
            Err(EncodeError::Placement { path, reason })
                if path == "card"
                    && reason.as_str() == "a usage record names a key that no record of the family holds"
        ),
        "{:?}",
        result.as_ref().map(|encoded| encoded.detail_id.as_str())
    );
}

/// Give each member and view of the round-trip family its own value of each field that a
/// component family file carries, so that a dropped, swapped or misplaced field changes the
/// read. Only the parent owns the schema, the controls and the usage lists of the head.
fn distinguish(parent: &mut EntryDetail, variant: &mut EntryDetail) {
    parent.details.description = "A card.".into();
    parent.details.related_docs = vec!["Card guidelines".into()];
    variant.details.description = "A compact card.".into();
    parent.reasons = Some(vec![EntryChangeReason::Material]);
    variant.reasons = Some(vec![EntryChangeReason::Inputs]);
    parent.before = decode(json!({"path":"card","title":"Card","suppliedSlots":["icon"]}));
    variant.before = decode(json!({"path":"card/compact","title":"Compact",
        "props":{"tone":["string","narrow"]}}));
    parent.props = decode(json!({"tone":["string","wide"]}));
    variant.props = decode(json!({"tone":["string","compact"]}));
    parent.prop_schema = decode(json!({"type":"object","additionalProperties":false,
        "properties":{"tone":{"type":"string"}}}));
    parent.controls = decode(json!({"tone":{"kind":"text"}}));
    parent.control_order = Some(vec!["tone".into()]);
    parent.workspace = Some(Workspace {
        comparison_eligible: true,
        used_by: decode(
            json!([{"entryPath":"screens/home","entryKind":"screen","title":"Home",
            "viewport":"mobile","colorScheme":"light","instanceKey":"a1".repeat(32),
            "direct":true,"removed":false,"comparisonEligible":true,"instances":1,"views":1}]),
        ),
        affected: Some(vec![]),
        related_components: decode(json!([{"path":"icon","title":"Icon"}])),
        input_changes: vec![],
    });
    variant.workspace = Some(Workspace {
        comparison_eligible: false,
        used_by: None,
        affected: None,
        related_components: vec![],
        input_changes: decode(
            json!([{"instanceId":"button","title":"Button","viewport":"mobile",
            "colorScheme":"light","variantPath":"card/compact",
            "before":{"label":["string","Open"]},"after":{"label":["string","Close"]}}]),
        ),
    });
    for (number, view) in parent
        .views
        .iter_mut()
        .chain(&mut variant.views)
        .enumerate()
    {
        view.document_key = number.to_string().repeat(64);
    }
    let first = &mut parent.views[0];
    first.state = Some(ReviewState::Changed);
    first.ignored_ids = Some(vec!["action".into()]);
    first.resource_evidence = decode(json!({"rules":[{"stylesheet":"styles/card.css",
        "selector":".card","status":"matched","owner":{"kind":"entry"}}],"resources":[]}));
    let third = &mut parent.views[2];
    third.state = Some(ReviewState::Unchanged);
    third.ignored_ids = Some(vec![]);
    third.resource_evidence = decode(json!({"rules":[],"resources":[]}));
    third.same_document = Some(True);
    let compact = &mut variant.views[0];
    compact.state = Some(ReviewState::IgnoredOnly);
    compact.ignored_ids = Some(vec!["badge-1".into()]);
    compact.resource_evidence = decode(json!({"rules":[],"resources":[{"path":"assets/dot.svg",
        "owner":{"kind":"component","path":"icon"}}]}));
}

/// Decode a public value of a member from its JSON shape.
fn decode<T: DeserializeOwned>(value: Value) -> T {
    serde_json::from_value(value).unwrap()
}
