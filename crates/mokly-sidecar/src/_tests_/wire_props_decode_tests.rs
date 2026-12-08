//! One-pass component prop decoding through all render result paths.

use std::collections::BTreeMap;

use mokly_model::wire_props::{
    ArrayTag, BooleanTag, ComponentWireValue, NullTag, NumberTag, ObjectTag, StringTag,
};
use serde_json::json;

use crate::client_origins::Origins;
use crate::error::{Error, ProtocolError};
use crate::results::StoryRender;
use crate::wire::{MethodResult, Request, Response};

/// Props in every accepted tagged form, the one-entry tag map included.
const ALL_FORMS: &str = r#"{"null":[{"null":null}],"boolean":["boolean",true],"number":["number","1"],"string":["string","text"],"array":["array",[["null"],["string","nested"]]],"object":["object",[["duplicate",["string","first"]],["duplicate",["string","last"]]]]}"#;

/// A value that fails deep inside nested arrays and objects.
const NESTED_FAILURE: &str = r#"{"value":["array",[["object",[["nested",["number",1]]]]]]}"#;

fn component_request() -> Request {
    serde_json::from_value(json!({
        "id": 1,
        "method": "renderComponent",
        "params": {
            "generation": "g",
            "handle": "entry.tsx#Entry",
            "entry": {"path": "entry", "title": "Entry"},
            "props": {},
            "viewport": "mobile",
            "colorScheme": "light",
            "slots": {},
            "ignoreScope": "enabled"
        }
    }))
    .unwrap()
}

fn render_result(props: &str) -> String {
    format!(
        r#"{{"html":"","styles":[],"markers":[],"resources":[],"instances":[{{"regionId":"r","key":"k","id":"i","componentPath":"entry","owner":{{"kind":"entry"}},"order":0,"props":{props},"propsKey":"p"}}],"slots":[]}}"#
    )
}

fn story_request() -> Request {
    serde_json::from_value(json!({
        "id": 1,
        "method": "renderStory",
        "params": {
            "generation": "g",
            "storyId": "entry.stories.tsx#Story",
            "props": {},
            "viewport": "mobile",
            "colorScheme": "light"
        }
    }))
    .unwrap()
}

fn decode_result(request: &Request, props: &str) -> crate::error::Result<MethodResult> {
    let response: Response =
        serde_json::from_str(&format!(r#"{{"id":1,"result":{}}}"#, render_result(props))).unwrap();
    response.decode_result(request, &Origins::default())
}

fn decode_component_result(props: &str) -> crate::error::Result<MethodResult> {
    decode_result(&component_request(), props)
}

fn expected_props() -> BTreeMap<String, ComponentWireValue> {
    BTreeMap::from([
        (
            "array".into(),
            ComponentWireValue::Array(
                ArrayTag::Value,
                vec![
                    ComponentWireValue::Null([NullTag::Value]),
                    ComponentWireValue::String(StringTag::Value, "nested".into()),
                ],
            ),
        ),
        (
            "boolean".into(),
            ComponentWireValue::Boolean(BooleanTag::Value, true),
        ),
        ("null".into(), ComponentWireValue::Null([NullTag::Value])),
        (
            "number".into(),
            ComponentWireValue::Number(NumberTag::Value, "1".into()),
        ),
        (
            "object".into(),
            ComponentWireValue::Object(
                ObjectTag::Value,
                vec![
                    (
                        "duplicate".into(),
                        ComponentWireValue::String(StringTag::Value, "first".into()),
                    ),
                    (
                        "duplicate".into(),
                        ComponentWireValue::String(StringTag::Value, "last".into()),
                    ),
                ],
            ),
        ),
        (
            "string".into(),
            ComponentWireValue::String(StringTag::Value, "text".into()),
        ),
    ])
}

#[test]
fn render_component_props_decode_all_wire_value_forms_in_one_pass() {
    let MethodResult::Render(render) = decode_component_result(ALL_FORMS).unwrap() else {
        panic!("component result decoded as another method");
    };
    assert_eq!(render.instances[0].props, expected_props());
}

#[test]
fn render_story_props_decode_all_wire_value_forms_through_content() {
    let MethodResult::StoryRender(StoryRender::Rendered(render)) =
        decode_result(&story_request(), ALL_FORMS).unwrap()
    else {
        panic!("story result decoded as another method");
    };
    assert_eq!(render.instances[0].props, expected_props());
}

#[test]
fn render_component_props_decode_keeps_the_last_duplicate_top_level_key() {
    let props = r#"{"value":["string","first"],"value":["string","last"]}"#;
    let MethodResult::Render(render) = decode_component_result(props).unwrap() else {
        panic!("component result decoded as another method");
    };
    assert_eq!(
        render.instances[0].props.get("value"),
        Some(&ComponentWireValue::String(StringTag::Value, "last".into()))
    );
}

#[test]
fn render_component_props_decode_rejects_invalid_wire_value_forms_with_one_error() {
    for (name, props) in [
        ("extra element", r#"{"value":["null",null]}"#),
        ("missing element", r#"{"value":["boolean"]}"#),
        ("number text", r#"{"value":["number",1]}"#),
        ("boolean value", r#"{"value":["boolean","true"]}"#),
        (
            "two tag map entries",
            r#"{"value":[{"null":null,"string":null}]}"#,
        ),
        ("non-null tag map value", r#"{"value":[{"null":true}]}"#),
        ("unknown tag", r#"{"value":["unknown"]}"#),
        ("nested failure", NESTED_FAILURE),
    ] {
        let error = decode_component_result(props).unwrap_err();
        let Error::Protocol(ProtocolError::Json { source }) = error else {
            panic!("{name} returned another error variant");
        };
        assert_eq!(
            source.to_string(),
            "data did not match any variant of untagged enum ComponentWireValue",
            "{name}"
        );
    }
}

#[test]
fn render_story_props_decode_reports_the_untagged_story_error() {
    let error = decode_result(&story_request(), NESTED_FAILURE).unwrap_err();
    let Error::Protocol(ProtocolError::Json { source }) = error else {
        panic!("story failure returned another error variant");
    };
    assert_eq!(
        source.to_string(),
        "data did not match any variant of untagged enum StoryRender"
    );
}
