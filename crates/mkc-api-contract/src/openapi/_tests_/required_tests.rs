//! Response fields stay required or appear on the explicit omission list.

#![allow(clippy::unwrap_used)]

use std::collections::BTreeSet;

use rpc_error::RpcError;
use serde_json::{Value, json, to_value};

use crate::error::ApiError;
use crate::test_support::omissions::OMITTED;
use crate::test_support::response_validation::{document, resolve_reference};

#[test]
fn every_response_property_is_required_or_a_checked_serde_omission() {
    let mut seen = BTreeSet::new();
    let mut omissions = BTreeSet::new();
    for item in document()["paths"].as_object().unwrap().values() {
        for operation in item.as_object().unwrap().values() {
            for response in operation["responses"].as_object().unwrap().values() {
                let (response, _) = resolve_reference(response, "");
                if let Some(schema) = response.pointer("/content/application~1json/schema") {
                    inspect(schema, &BTreeSet::new(), &mut seen, &mut omissions);
                }
            }
        }
    }
    assert_eq!(omissions, OMITTED.into_iter().collect());
}

fn inspect<'a>(
    schema: &'a Value,
    inherited: &BTreeSet<&'a str>,
    seen: &mut BTreeSet<String>,
    omissions: &mut BTreeSet<(&'static str, &'static str)>,
) {
    if let Some(reference) = schema["$ref"].as_str() {
        if seen.insert(reference.into()) {
            inspect(
                document()
                    .pointer(reference.strip_prefix('#').unwrap())
                    .unwrap(),
                inherited,
                seen,
                omissions,
            );
        }
        return;
    }
    let mut required = inherited.clone();
    required.extend(
        schema["required"]
            .as_array()
            .into_iter()
            .flatten()
            .map(|name| name.as_str().unwrap()),
    );
    if let Some(branches) = schema["allOf"].as_array() {
        for branch in branches {
            required.extend(
                branch["required"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .map(|name| name.as_str().unwrap()),
            );
        }
    }
    if let Some(properties) = schema["properties"].as_object() {
        for (name, property) in properties {
            if !required.contains(name.as_str()) {
                let omission = OMITTED.iter().find(|(pointer, field)| {
                    *field == name && document().pointer(pointer).unwrap() == schema
                });
                assert!(
                    omission.is_some(),
                    "unexpected optional response field: {name}: {schema}"
                );
                omissions.insert(*omission.unwrap());
            }
            inspect(property, &BTreeSet::new(), seen, omissions);
        }
    }
    if let Some(items) = schema.get("items") {
        inspect(items, &BTreeSet::new(), seen, omissions);
    }
    for keyword in ["allOf", "oneOf", "anyOf"] {
        for branch in schema[keyword].as_array().into_iter().flatten() {
            inspect(branch, &required, seen, omissions);
        }
    }
}

#[test]
fn every_error_variant_requires_its_request_id_and_its_data() {
    let variants = document()["components"]["schemas"]["Error"]["properties"]["error"]["oneOf"]
        .as_array()
        .unwrap();
    for variant in variants {
        let mut expected = vec!["code", "reason", "message", "request_id"];
        if variant["properties"].get("data").is_some() {
            expected.push("data");
        }
        assert_eq!(variant["required"], json!(expected));
    }
    let error = RpcError::from(ApiError::NotFound)
        .with_request_id("contract-test")
        .output();
    let error = to_value(error).unwrap();
    assert!(error["error"].get("data").is_none());
    assert_eq!(error["error"]["request_id"], "contract-test");
}
