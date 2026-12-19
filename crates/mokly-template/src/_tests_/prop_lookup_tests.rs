//! Rendering with missing optional keys in prop objects.

use minijinja::ErrorKind;
use serde_json::{Value, from_value, json};

use crate::engine::Engine;
use crate::error::TemplateError;
use crate::rendered::{HandleValue, RenderedBody};

#[test]
fn compares_only_supplied_keys_in_both_operand_orders() {
    let schema = json!({"properties": {"rows": {"type": "array", "items": {
        "type": "object",
        "properties": {"tags": {"type": "array"}, "name": {"type": "string"}}
    }}}});
    let props = json!({"rows": [{"tags": []}, {"name": "x"}]});
    let source = concat!(
        "{% set a = rows[0] %}{% set b = rows[1] %}",
        "{{ a == b }}|{{ b == a }}|{{ a != b }}|{{ b != a }}"
    );
    let body = render(source, &schema, &props).unwrap();
    assert_eq!(body.text, "false|false|true|true");
}

#[test]
fn an_optional_any_of_key_prints_empty_by_dot_and_fails_by_subscript() {
    let schema = json!({"properties": {"details": {"anyOf": [
        {"type": "object", "properties": {"note": {"type": "string"}}},
        {"type": "null"}
    ]}}});
    let props = json!({"details": {}});
    let body = render("[{{ details.note }}]", &schema, &props).unwrap();
    assert_eq!(body.text, "[]");
    let result = render("{{ details['note'] }}", &schema, &props);
    assert!(
        matches!(&result, Err(TemplateError::Render { source, .. }) if source.kind() == ErrorKind::UndefinedError),
        "expected an undefined value error, got {result:?}"
    );
}

#[test]
fn a_missing_hyphenated_key_prints_empty_and_is_not_a_map_member() {
    let schema = json!({"properties": {"details": {"properties": {"short-note": {}}}}});
    let props = json!({"details": {}});
    let source = "[{{ details.short-note }}]{{ 'short-note' in details }}";
    let body = render(source, &schema, &props).unwrap();
    assert_eq!(body.text, "[]false");
}

#[test]
fn a_missing_value_path_omits_the_attribute_and_membership_sees_supplied_keys() {
    let schema = json!({"properties": {"details": {"properties": {"name": {}, "note": {}}}}});
    let props = json!({"details": {"name": "x"}});
    let source = concat!(
        "<ui-item note='$details.note'></ui-item>",
        "<textarea>{% if true %}</textarea>",
        "<ui-item note='$details.note'></ui-item>",
        "{% else %}Raw</textarea>{% endif %}",
        "{{ 'name' in details }}|{{ 'note' in details }}"
    );
    let body = render(source, &schema, &props).unwrap();
    let handles: Vec<_> = body
        .handles
        .sites()
        .map(|(offset, token)| body.handles.resolve(token, offset))
        .collect();
    assert_eq!(handles, [Some(&HandleValue::OmitAttribute); 2]);
    assert_eq!(body.text.rsplit_once("</ui-item>").unwrap().1, "true|false");
}

fn render(source: &str, schema: &Value, props: &Value) -> Result<RenderedBody, TemplateError> {
    let mut engine = Engine::new();
    engine.compile("body", source, &from_value(schema.clone()).unwrap())?;
    engine.render("body", &from_value(props.clone()).unwrap())
}
