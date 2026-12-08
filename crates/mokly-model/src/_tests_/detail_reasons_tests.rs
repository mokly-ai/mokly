//! The strict detail reader accepts review reason shapes without weakening its boundary.

use serde_json::{Value, json};

use crate::readers;
use crate::review::EntryChangeReason;

fn detail() -> Value {
    json!({"schemaVersion":5,"kind":"component","path":"sample","propSchema":{"type":"object","additionalProperties":false},
        "controls":{},"controlOrder":[],"identity":{"id":"a".repeat(64),"title":"Mokly"},"detailId":"c".repeat(64),"revision":0,
        "records":{"instances":[],"slots":[],"ranges":[]},
        "entries":[{"path":"sample","props":{},"details":{"description":"","relatedDocs":[]},"views":[]}]})
}

/// The reasons of the file's first entry, as the strict reader reads them.
fn reasons(value: &Value) -> Option<Vec<EntryChangeReason>> {
    let read = readers::detail(&value.to_string()).unwrap();
    let entry = read.entries().next().unwrap();
    entry.reasons().map(<[_]>::to_vec)
}

#[test]
fn strict_reader_preserves_absent_empty_and_review_reason_records() {
    let mut value = detail();
    assert_eq!(reasons(&value), None);
    for (kind, supplied, expected) in [
        ("component", json!([]), vec![]),
        (
            "component",
            json!([{ "kind": "implementation" }]),
            vec![EntryChangeReason::Implementation],
        ),
        (
            "screen",
            json!([{ "kind": "dependency", "path": "static/theme.css" }, { "kind": "material" }]),
            vec![
                EntryChangeReason::Dependency {
                    path: "static/theme.css".into(),
                },
                EntryChangeReason::Material,
            ],
        ),
        (
            "use-case",
            json!([{ "kind": "screen", "screenPath": "home/variant" }]),
            vec![EntryChangeReason::Screen {
                screen_path: "home/variant".into(),
            }],
        ),
    ] {
        value["kind"] = json!(kind);
        if kind == "use-case" {
            for field in ["controlOrder", "propSchema", "controls"] {
                value.as_object_mut().unwrap().remove(field);
            }
            value["entries"][0].as_object_mut().unwrap().remove("props");
        }
        value["entries"][0]["reasons"] = supplied;
        assert_eq!(reasons(&value), Some(expected), "{kind}");
    }
    value.as_object_mut().unwrap().remove("revision");
    value["snapshotId"] = json!("d".repeat(64));
    value["kind"] = json!("component");
    for field in ["controlOrder", "propSchema", "controls"] {
        value[field] = detail()[field].clone();
    }
    value["entries"][0]["props"] = json!({});
    value["entries"][0]["workspace"] =
        json!({"comparisonEligible":false,"relatedComponents":[],"inputChanges":[]});
    value["usedBy"] = json!([]);
    value["affected"] = json!([]);
    value["entries"][0]["reasons"] = json!([{ "kind": "removed" }]);
    assert_eq!(reasons(&value), Some(vec![EntryChangeReason::Removed]));
}

#[test]
fn strict_reader_rejects_malformed_or_noncanonical_reasons() {
    for reasons in [
        json!(null),
        json!({ "kind": "material" }),
        json!(["material"]),
        json!([{ "kind": "unknown" }]),
        json!([{ "kind": "dependency" }]),
        json!([{ "kind": "dependency", "path": 1 }]),
        json!([{ "kind": "screen", "screen_path": "home" }]),
        json!([{ "kind": "material", "extra": true }]),
        json!([{ "kind": "material" }, { "kind": "dependency", "path": "static/a.css" }]),
        json!([{ "kind": "material" }, { "kind": "material" }]),
        json!([{ "kind": "dependency", "path": "static/\u{e000}.css" }, { "kind": "dependency", "path": "static/\u{10000}.css" }]),
    ] {
        let mut value = detail();
        value["entries"][0]["reasons"] = reasons;
        assert!(readers::detail(&value.to_string()).is_err(), "{value}");
    }
}
