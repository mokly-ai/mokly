//! Public family files keep each view's usage and enforce the build file limit.

use std::cell::RefCell;

use mokly_model::canonical;
use mokly_model::detail_encoding::{EncodeError, FamilyOutput, family};
use mokly_model::public_detail::EntryDetail;
use mokly_model::read_contract::ContractViolation;
use mokly_model::readers::{self, ReadError};
use serde_json::{Value, json};

fn screen(path: &str) -> EntryDetail {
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

#[test]
fn family_table_keeps_distinct_records_and_expands_every_view_in_order() {
    let first = json!({"key":"a".repeat(64),"id":"button","componentId":"button",
        "owner":{"kind":"entry"},"order":0,"props":{"label":["string","Open"]},
        "propsKey":"1".repeat(64),"source":{"path":"specs/home.html","line":5,"column":7}});
    let different = json!({"key":"a".repeat(64),"id":"button","componentId":"button",
        "owner":{"kind":"entry"},"order":0,"props":{"label":["string","Close"]},
        "propsKey":"2".repeat(64)});
    let added = json!({"key":"b".repeat(64),"id":"icon","componentId":"icon",
        "owner":{"kind":"instance","instanceKey":"a".repeat(64)},"order":0,
        "slotKey":"c".repeat(64),"props":{"size":["number","-0"]},"propsKey":"3".repeat(64)});
    let slot = json!({"key":"c".repeat(64),"instanceKey":"a".repeat(64),"name":"glyph","owner":{"kind":"entry"}});
    let root = json!({"id":"r-0","target":{"kind":"instance","instanceKey":"a".repeat(64)}});
    let slot_range =
        json!({"id":"r-1","target":{"kind":"slot","slotKey":"c".repeat(64)},"parentId":"r-0"});
    let added_range = json!({"id":"r-2","target":{"kind":"instance","instanceKey":"b".repeat(64)},"parentId":"r-1"});
    let shared_view =
        json!({"status":"ready","instances":[first],"slots":[slot],"ranges":[root,slot_range]});
    let differing_view =
        json!({"status":"ready","instances":[different],"slots":[],"ranges":[root]});
    let variant_view = json!({"status":"ready","instances":[first,added],"slots":[slot],"ranges":[root,slot_range,added_range]});
    let mut parent = screen("home");
    let mut variant = screen("home/variant");
    for (target, views) in [
        (
            &mut parent,
            vec![
                ("mobile", "light", &shared_view),
                ("mobile", "dark", &shared_view),
                ("desktop", "light", &differing_view),
            ],
        ),
        (&mut variant, vec![("mobile", "light", &variant_view)]),
    ] {
        target.views = views.into_iter().map(|(viewport,color,usage)| {
            serde_json::from_value(json!({"viewport":viewport,"colorScheme":color,"documentKey":"d".repeat(64),"usage":usage})).unwrap()
        }).collect();
    }
    let encoded = family(&[&parent, &variant], FamilyOutput::Build, &|_| {}).unwrap();
    let text = std::str::from_utf8(&encoded.bytes).unwrap();
    let wire: Value = serde_json::from_str(text).unwrap();
    assert_eq!(
        wire["records"],
        json!({"instances":[first,different,added],"slots":[slot],"ranges":[root,slot_range,added_range]})
    );
    assert_eq!(
        wire["entries"][0]["views"][0]["usage"],
        json!({"status":"ready","instances":[0],"slots":[0],"ranges":[0,1]})
    );
    assert_eq!(
        wire["entries"][0]["views"][1]["usage"],
        json!({"status":"ready","instances":[0],"slots":[0],"ranges":[0,1]})
    );
    assert_eq!(
        wire["entries"][0]["views"][2]["usage"],
        json!({"status":"ready","instances":[1],"slots":[],"ranges":[0]})
    );
    assert_eq!(
        wire["entries"][1]["views"][0]["usage"],
        json!({"status":"ready","instances":[0,2],"slots":[0],"ranges":[0,1,2]})
    );
    assert_eq!(encoded.detail_id, canonical::detail_id(&wire).unwrap());
    parent.detail_id.clone_from(&encoded.detail_id);
    variant.detail_id.clone_from(&encoded.detail_id);
    for decoded in [
        readers::detail(text).unwrap(),
        readers::detail_lenient(text).unwrap(),
    ] {
        let actual: Vec<_> = decoded
            .iter()
            .flat_map(|entry| &entry.views)
            .map(|view| serde_json::to_value(&view.usage).unwrap())
            .collect();
        assert_eq!(
            actual,
            [
                shared_view.clone(),
                shared_view.clone(),
                differing_view.clone(),
                variant_view.clone()
            ]
        );
        assert_eq!(decoded, [parent.clone(), variant.clone()]);
    }
    let mut invalid = wire;
    invalid["entries"][1]["views"][0]["usage"]["instances"][1] = json!(3);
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
fn build_and_serve_warn_for_a_family_over_half_the_limit() {
    let mut detail = screen("nested/above-half");
    detail.details.description = "x".repeat(32 * 1024 * 1024);
    for output in [FamilyOutput::Build, FamilyOutput::Serve] {
        let warnings = RefCell::new(Vec::new());
        let encoded = family(&[&detail], output, &|path| {
            warnings.borrow_mut().push(path.to_owned())
        })
        .unwrap();
        assert_eq!(warnings.into_inner(), ["nested/above-half"]);
        assert!(encoded.bytes.len() > 32 * 1024 * 1024);
    }
}

#[test]
fn build_refuses_an_oversized_family_with_its_path_and_recovery() {
    let mut detail = screen("nested/above-limit");
    detail.details.description = "x".repeat(64 * 1024 * 1024);
    let result = family(&[&detail], FamilyOutput::Build, &|_| {});
    assert!(
        matches!(&result, Err(EncodeError::TooLarge { path }) if path == "nested/above-limit"),
        "expected the build ceiling error, got {}",
        result
            .as_ref()
            .err()
            .map(ToString::to_string)
            .unwrap_or_else(|| "success".into())
    );
    assert_eq!(
        result.unwrap_err().to_string(),
        "Family \"nested/above-limit\" exceeds the 64 MiB detail file limit. Move variants to another entry, or pass less nested data."
    );
    let warnings = RefCell::new(Vec::new());
    let served = family(&[&detail], FamilyOutput::Serve, &|path| {
        warnings.borrow_mut().push(path.to_owned())
    })
    .unwrap();
    assert_eq!(warnings.into_inner(), ["nested/above-limit"]);
    assert!(served.bytes.len() > 64 * 1024 * 1024);
}
