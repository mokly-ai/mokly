//! Boundary cases for the fields of client presence events.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, error::Category, from_value, json, to_value};

use crate::messages::ClientEvent;

#[test]
fn presence_accepts_the_boundary_values_and_an_absent_frame_viewport_or_key() {
    let mut max_location = location();
    max_location["branch"] = json!("é".repeat(127) + "a");
    max_location["commit"] = json!("1a".repeat(32));
    max_location["screenPath"] = json!("a".repeat(256));
    max_location["pullRequest"] = json!(1);
    let mut max_frame = frame();
    max_frame["branch"] = max_location["branch"].clone();
    max_frame["commit"] = max_location["commit"].clone();
    max_frame["stepIndex"] = json!(1_000_000);
    max_frame["screenPath"] = json!("a".repeat(256));
    let mut live_location = location();
    live_location["commit"] = Value::Null;
    let mut live_frame = frame();
    live_frame["commit"] = Value::Null;
    let cases = [
        json!({"type": "location", "location": max_location}),
        json!({"type": "location", "location": live_location}),
        json!({"type": "cursor", "cursor": {
            "frame": max_frame, "x": -1_000_000.0, "y": 1_000_000.0, "dx": 0.0, "dy": 1.0
        }}),
        json!({"type": "view", "view": {
            "frame": frame(), "zoom": 0.08, "x": 1.0, "y": 0.0
        }}),
        json!({"type": "view", "view": {
            "frame": frame(), "zoom": 4.0, "x": 1.0, "y": 0.0
        }}),
        json!({"type": "selection", "selection": {"frame": live_frame}}),
    ];
    for wire in cases {
        let event = from_value::<ClientEvent>(wire.clone()).unwrap();
        assert_eq!(to_value(event).unwrap(), wire);
    }
}

#[test]
fn presence_rejects_out_of_range_and_missing_fields_of_known_kinds() {
    let cases = [
        ("/location/commit", json!("a".repeat(39))),
        ("/location/commit", json!("A".repeat(40))),
        ("/location/commit", json!("g".repeat(64))),
        ("/location/commit", json!(3)),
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
        ("/cursor/frame/commit", json!("a".repeat(41))),
        ("/cursor/frame/commit", json!("a".repeat(64) + "\n")),
        ("/cursor/frame/branch", json!("")),
        ("/cursor/frame/branch", json!("with\ncontrol")),
        ("/cursor/frame/branch", json!("é".repeat(128))),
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
        &["location", "commit"][..],
        &["location", "pullRequest"][..],
        &["location", "screenPath"][..],
        &["cursor", "frame", "branch"][..],
        &["cursor", "frame", "commit"][..],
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
            [kind, object, field] => wire[*kind][*object].as_object_mut().unwrap().remove(*field),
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
        "commit": "a".repeat(40), "branch": "main", "pullRequest": null,
        "screenPath": null, "viewport": "both", "colorScheme": "light"
    })
}

fn frame() -> Value {
    json!({
        "commit": "a".repeat(40), "branch": "main",
        "screenPath": "account/home", "colorScheme": "light"
    })
}
