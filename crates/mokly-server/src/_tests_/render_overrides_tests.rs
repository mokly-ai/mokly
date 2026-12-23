//! Live edits of instances inside a view validate against each instance's component.

use mokly_model::readers;
use serde_json::{Value, json};

use crate::publication_support::fixture_details;
use crate::render_request::{Rejection, RenderRequest, ValidatedRender, validate};

fn accepted(instances: Value) -> Result<ValidatedRender, Rejection> {
    let mut index = readers::index(include_str!(
        "../../../../docs/protocol/fixtures/catalogue.json"
    ))
    .unwrap();
    index.revision = 1;
    let details = fixture_details();
    let request: RenderRequest = serde_json::from_value(json!({
        "entryPath":"components/action", "viewport":"mobile", "colorScheme":"light",
        "revision":1, "pageId":"a".repeat(32), "overrides":{}, "instances":instances
    }))
    .unwrap();
    validate(&request, &index, &details)
}

fn one(key: &str, component: &str, overrides: Value) -> Value {
    json!({key:{"componentPath":component,"overrides":overrides}})
}

#[test]
fn an_accepted_instance_edit_keeps_its_component_and_leaves_the_entry_props() {
    let key = "0123456789abcdef".repeat(4);
    let edited = accepted(one(
        &key,
        "components/action",
        json!({"label":{"kind":"set","value":"Edited"}}),
    ))
    .unwrap();
    let saved = accepted(json!({})).unwrap();
    assert_eq!(edited.props, saved.props);
    assert!(saved.instances.is_empty());
    let edit = &edited.instances[&key];
    assert_eq!(edit.component_path, "components/action");
    assert_eq!(
        serde_json::to_value(&edit.set).unwrap(),
        json!({"label":"Edited"})
    );
    assert!(edit.unset.is_empty());
}

#[test]
fn an_instance_edit_rejects_keys_components_and_values_outside_its_contract() {
    let key = "a".repeat(64);
    let label = json!({"label":{"kind":"set","value":"Edited"}});
    for (case, instances) in [
        ("short key", one("abc", "components/action", label.clone())),
        (
            "foreign key",
            one(&"z".repeat(64), "components/action", label.clone()),
        ),
        ("unknown component", one(&key, "absent", label)),
        (
            "unknown prop",
            one(
                &key,
                "components/action",
                json!({"missing":{"kind":"unset"}}),
            ),
        ),
        (
            "required prop",
            one(&key, "components/action", json!({"label":{"kind":"unset"}})),
        ),
        (
            "invalid value",
            one(
                &key,
                "components/action",
                json!({"label":{"kind":"set","value":null}}),
            ),
        ),
    ] {
        assert_eq!(
            accepted(instances).unwrap_err(),
            Rejection::InvalidInput,
            "{case}"
        );
    }
}

#[test]
fn the_instance_wire_rejects_unknown_fields() {
    let edit = json!({"componentPath":"components/action","overrides":{},"source":"a.tsx"});
    assert!(serde_json::from_value::<super::InstanceOverrides>(edit).is_err());
}
