//! Boundary cases for the fields of client presence events.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, error::Category, from_value, json, to_value};
use uuid::Uuid;

use crate::messages::ClientEvent;

#[test]
fn presence_accepts_the_boundary_values_and_an_absent_frame_viewport_or_key() {
    let mut max_location = location();
    max_location["branch"] = json!("é".repeat(127) + "a");
    max_location["screenPath"] = json!("a".repeat(256));
    max_location["pullRequest"] = json!(1);
    let mut max_frame = frame();
    max_frame["stepIndex"] = json!(1_000_000);
    max_frame["screenPath"] = json!("a".repeat(256));
    let cases = [
        json!({"type": "location", "location": max_location}),
        json!({"type": "cursor", "cursor": {
            "frame": max_frame, "x": -1_000_000.0, "y": 1_000_000.0, "dx": 0.0, "dy": 1.0
        }}),
        json!({"type": "view", "view": {
            "frame": frame(), "zoom": 0.08, "x": 1.0, "y": 0.0
        }}),
        json!({"type": "view", "view": {
            "frame": frame(), "zoom": 4.0, "x": 1.0, "y": 0.0
        }}),
        json!({"type": "selection", "selection": {"frame": frame()}}),
    ];
    for wire in cases {
        let event = from_value::<ClientEvent>(wire.clone()).unwrap();
        assert_eq!(to_value(event).unwrap(), wire);
    }
}

#[test]
fn presence_rejects_out_of_range_and_missing_fields_of_known_kinds() {
    let cases = [
        ("/location/publication", json!("not-a-uuid")),
        ("/location/branch", json!("")),
        ("/location/branch", json!("with\ncontrol")),
        ("/location/branch", json!("é".repeat(128))),
        ("/location/pullRequest", json!(0)),
        ("/location/pullRequest", json!(-1)),
        ("/location/pullRequest", json!(1.5)),
        ("/location/screenPath", json!("a".repeat(257))),
        ("/location/screenPath", json!("mokly-generated/file")),
        ("/location/screenPath", json!("account/AUX")),
        ("/location/viewport", json!("wide")),
        ("/location/colorScheme", json!("auto")),
        ("/cursor/frame/screenPath", json!("a".repeat(257))),
        ("/cursor/frame/screenPath", Value::Null),
        ("/cursor/frame/stepIndex", json!(1_000_001)),
        ("/cursor/frame/stepIndex", json!(0.5)),
        ("/cursor/frame/stepIndex", Value::Null),
        ("/cursor/frame/viewport", json!("both")),
        ("/cursor/frame/viewport", Value::Null),
        ("/cursor/x", json!(1_000_001)),
        ("/cursor/y", json!(-1_000_001)),
        ("/cursor/dx", json!("1")),
        ("/cursor/dy", Value::Null),
        ("/view/zoom", json!(0.079)),
        ("/view/zoom", json!(4.01)),
        ("/view/x", json!(1_000_001)),
        ("/view/y", json!(-1_000_001)),
        ("/selection/key", json!("a".repeat(63))),
        ("/selection/key", json!("A".repeat(64))),
        ("/selection/key", json!("g".repeat(64))),
        ("/selection/key", Value::Null),
    ];
    for (pointer, value) in cases {
        let kind = pointer.split('/').nth(1).unwrap();
        let mut wire = event(kind);
        let (parent, field) = pointer.rsplit_once('/').unwrap();
        wire.pointer_mut(parent).unwrap()[field] = value;
        assert_invalid(wire);
    }

    for fields in [
        &["location", "pullRequest"][..],
        &["location", "screenPath"][..],
        &["cursor", "y"][..],
        &["location"][..],
        &["cursor"][..],
        &["view"][..],
        &["selection"][..],
    ] {
        let mut wire = event(fields[0]);
        match fields {
            [kind] => wire.as_object_mut().unwrap().remove(*kind),
            [kind, field] => wire[*kind].as_object_mut().unwrap().remove(*field),
            _ => unreachable!("expected an event field"),
        };
        assert_invalid(wire);
    }
}

fn assert_invalid(wire: Value) {
    let error = from_value::<ClientEvent>(wire.clone()).unwrap_err();
    assert_eq!(error.classify(), Category::Data, "{wire}");
}

fn event(kind: &str) -> Value {
    let value = match kind {
        "location" => location(),
        "cursor" => json!({"frame": frame(), "x": 1.0, "y": 0.0, "dx": 0.0, "dy": 0.0}),
        "view" => json!({"frame": frame(), "zoom": 1.0, "x": 1.0, "y": 0.0}),
        "selection" => json!({"frame": frame(), "key": "a".repeat(64)}),
        _ => unreachable!("expected a presence event"),
    };
    json!({"type": kind, kind: value})
}

fn location() -> Value {
    json!({
        "publication": Uuid::from_u128(1), "branch": "main", "pullRequest": null,
        "screenPath": null, "viewport": "both", "colorScheme": "light"
    })
}

fn frame() -> Value {
    json!({
        "publication": Uuid::from_u128(1),
        "screenPath": "account/home", "colorScheme": "light"
    })
}
