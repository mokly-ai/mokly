//! Full replies keep the established typed result decoding rules.

use std::sync::Arc;

use serde_json::json;
use serde_json::value::{RawValue, to_raw_value};

use crate::client::SidecarClient;
use crate::client_origins::Origins;
use crate::wire::{Frame, Response};

use super::{Script, accepted, bundle, protocol_error, reply, restore, restored};

#[test]
fn full_replies_keep_null_defaults_and_ignore_unknown_fields() {
    let source = restore(1, "source", "full");
    let source = restored(&source);
    let mut script = Script::new(vec![reply(
        2,
        json!({
            "generation": "full", "compiled": source.compiled, "modules": source.modules,
            "reused": false, "plan": null, "unmappedDependencyDirectories": null,
            "restoredGeneration": {"unknownBeforeThisChange": true}, "extra": [1, false, null],
        }),
    )]);
    let result = accepted(script.client.request(&bundle(2)));
    assert_eq!(result.generation, "full");
    assert_eq!(
        serde_json::to_value(result.compiled).unwrap(),
        serde_json::to_value(&source.compiled).unwrap()
    );
    assert_eq!(
        serde_json::to_value(result.modules).unwrap(),
        serde_json::to_value(&source.modules).unwrap()
    );
    assert_eq!(result.plan, None);
    assert_eq!(result.unmapped_dependency_directories, None);
    assert_eq!(result.epoch, 0);
    assert_eq!(result.cache, None);
    assert!(!result.reused);
    script.finished(1);
}

#[test]
fn a_full_reply_without_its_outcome_is_malformed() {
    let source = restore(1, "source", "full");
    let source = restored(&source);
    let mut script = Script::new(vec![reply(
        2,
        json!({
            "generation": "full", "compiled": source.compiled, "modules": source.modules,
        }),
    )]);
    protocol_error(script.client.request(&bundle(2)));
    script.finished(1);
}

#[test]
fn duplicate_full_fields_keep_the_last_payload_value() {
    let source = restore(1, "source", "full");
    let source = restored(&source);
    let compiled = serde_json::to_string(&source.compiled).unwrap();
    let modules = serde_json::to_string(&source.modules).unwrap();
    let mut script = Script::new(vec![Ok(Frame::Response(Response::Success {
        id: 2,
        result: RawValue::from_string(format!(
            r#"{{"generation":"first","generation":"last","compiled":{compiled},"modules":{modules},"reused":true,"reused":false,"plan":{{"paths":[],"imports":[]}},"plan":null,"unmappedDependencyDirectories":["old"],"unmappedDependencyDirectories":null}}"#
        )).unwrap(),
    }))]);
    let result = accepted(script.client.request(&bundle(2)));
    assert_eq!(result.generation, "last");
    assert_eq!(result.plan, None);
    assert_eq!(result.unmapped_dependency_directories, None);
    script.finished(1);
}

#[test]
fn full_reply_sequences_keep_the_derived_bundle_shape() {
    let source = restore(1, "source", "sequence");
    let source = restored(&source);
    let response = Response::Success {
        id: 2,
        result: to_raw_value(&json!([
            null,
            null,
            source.compiled,
            "sequence",
            source.modules,
            false
        ]))
        .unwrap(),
    };
    let expected = json!({"generation": "sequence", "compiled": source.compiled, "modules": source.modules, "reused": false});
    let old = response
        .clone()
        .decode_result(&bundle(2), &Origins::default())
        .unwrap()
        .into_bundle();
    assert_eq!(serde_json::to_value(old).unwrap(), expected);
    let mut script = Script::new(vec![Ok(Frame::Response(response))]);
    let result = accepted(script.client.request(&bundle(2)));
    assert_eq!(serde_json::to_value(result).unwrap(), expected);
    script.finished(1);
}

#[test]
fn a_fresh_reply_carries_the_state_of_each_read_file() {
    let source = restore(1, "source", "full");
    let source = restored(&source);
    let mut script = Script::new(vec![reply(
        2,
        json!({
            "generation": "full", "compiled": source.compiled, "modules": source.modules,
            "reused": false, "readStates": {"entry.ts": "1:2:3:4"},
        }),
    )]);
    let result = accepted(script.client.request(&bundle(2)));
    let states = result.read_states.unwrap();
    assert_eq!(
        states.into_iter().collect::<Vec<_>>(),
        [("entry.ts".into(), Some("1:2:3:4".into()))]
    );
    script.finished(1);
}

#[test]
fn a_restored_reply_carries_the_state_of_each_checked_file() {
    let source = restore(1, "source", "short");
    let mut script = Script::new(vec![
        reply(1, json!(null)),
        reply(
            2,
            json!({
                "generation": "next", "restoredGeneration": "source",
                "readStates": {"entry.ts": "1:2:3:4"},
            }),
        ),
    ]);
    script.client.request(&source).unwrap();
    let result = accepted(script.client.request(&bundle(2)));
    assert!(Arc::ptr_eq(&result.compiled, &restored(&source).compiled));
    assert_eq!(
        result.read_states,
        Some([("entry.ts".into(), Some("1:2:3:4".into()))].into())
    );
    script.finished(2);
}
