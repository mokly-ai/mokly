//! A family file names each record by position, and both readers decode every view's records.

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::canonical;
use mokly_model::detail_encoding::{EncodeError, FamilyOutput, family};
use mokly_model::read_contract::ContractViolation;
use mokly_model::readers::{self, ReadError};
use mokly_model::usage::CatalogueUsage;
use serde_json::{Value, json};

use super::family::{component, family_usage, owned, view, without_source};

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
    let expected = usage.map(|usage| without_source(&usage));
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
            .map(|view| owned(view.usage()))
            .collect();
        assert_eq!(decoded, expected);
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
                    && *reason == "a usage record names a key that no record of the family holds"
        ),
        "{:?}",
        result.as_ref().map(|encoded| encoded.detail_id.as_str())
    );
}
