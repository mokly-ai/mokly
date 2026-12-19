//! Value paths and their render-local handle results.

use mokly_model::data::DataValue;
use mokly_model::prop_schema::PropSchema;
use serde_json::{Value, from_value, json};

use crate::engine::Engine;
use crate::rendered::{HandleValue, RenderedBody};

fn render(source: &str, schema: Value, props: Value) -> RenderedBody {
    let mut engine = Engine::new();
    engine
        .compile("body", source, &from_value(schema).unwrap())
        .unwrap();
    engine.render("body", &from_value(props).unwrap()).unwrap()
}

fn attribute<'a>(body: &'a RenderedBody, name: &str) -> (usize, &'a str) {
    let prefix = format!(" {name}=\"");
    let start = body.text.find(&prefix);
    assert!(
        start.is_some(),
        "expected quoted attribute {name} in {}",
        body.text
    );
    let start = start.unwrap() + prefix.len();
    (start, body.text[start..].split_once('"').unwrap().0)
}

fn resolve<'a>(body: &'a RenderedBody, name: &str) -> Option<&'a HandleValue> {
    let (start, text) = attribute(body, name);
    body.handles.resolve(text, start)
}

#[test]
fn prop_paths_pass_scalars_arrays_and_objects_unchanged() {
    let source = concat!(
        "🙂<ui-item flag=\"$flag\" cleared=$cleared zero='$zero' empty='$empty' ",
        "rows='$rows' item='$item' field='$item.field' dashed='$a-b.c-d' amount='$amount'>"
    );
    let schema = json!({"properties": {
        "flag": {}, "cleared": {}, "zero": {}, "empty": {}, "rows": {}, "amount": {},
        "item": {"properties": {"field": {}, "missing": {}}},
        "a-b": {"properties": {"c-d": {}}}
    }});
    let body = render(
        source,
        schema,
        json!({"flag": false, "cleared": null, "zero": 0, "empty": "", "rows": [0, {"a": true}],
            "item": {"field": "<ok>"}, "a-b": {"c-d": true}, "amount": -0.0}),
    );
    for (name, expected) in [
        ("flag", json!(false)),
        ("cleared", json!(null)),
        ("zero", json!(0)),
        ("empty", json!("")),
        ("rows", json!([0, {"a": true}])),
        ("item", json!({"field": "<ok>"})),
        ("field", json!("<ok>")),
        ("dashed", json!(true)),
        ("amount", json!(-0.0)),
    ] {
        let expected: DataValue = from_value(expected).unwrap();
        assert_eq!(
            resolve(&body, name),
            Some(&HandleValue::Prop(expected)),
            "{name}"
        );
        assert_eq!(
            body.source_offset(attribute(&body, name).0),
            source.find(&format!("{name}="))
        );
    }
}

#[test]
fn scoped_paths_read_loop_set_and_macro_values() {
    let source = concat!(
        "{% set local = [1, {'a': false}, 9007199254740993] %}",
        "{% macro item(arg) %}<ui-item macro-arg='$arg' macro-field='$arg.a-b'></ui-item>{% endmacro %}",
        "{% for row in rows %}<ui-item loop-row='$row' loop-key='$row.id' ",
        "set-value='$local'></ui-item>{{ item({'a-b': 3}) }}{% endfor %}"
    );
    let body = render(
        source,
        json!({"properties": {"rows": {}}}),
        json!({"rows": [{"id": "one"}]}),
    );
    for (name, expected) in [
        ("loop-row", json!({"id": "one"})),
        ("loop-key", json!("one")),
        ("set-value", json!([1, {"a": false}, 9007199254740992.0])),
        ("macro-arg", json!({"a-b": 3})),
        ("macro-field", json!(3)),
    ] {
        let expected: DataValue = from_value(expected).unwrap();
        assert_eq!(
            resolve(&body, name),
            Some(&HandleValue::Prop(expected)),
            "{name}"
        );
    }
    assert_eq!(
        body.source_offset(attribute(&body, "macro-arg").0),
        source.find("{{ item({'a-b': 3})")
    );
}

#[test]
fn a_loop_variable_shadows_a_declared_prop() {
    let source = concat!(
        "{% for item in rows %}<ui-item inner='$item.id'></ui-item>{% endfor %}",
        "<ui-item outer='$item'></ui-item>"
    );
    let body = render(
        source,
        json!({"properties": {"item": {"type": "string"}, "rows": {}}}),
        json!({"item": "outside", "rows": [{"id": "inside"}]}),
    );
    assert_eq!(
        resolve(&body, "inner"),
        Some(&HandleValue::Prop(DataValue::String("inside".into())))
    );
    assert_eq!(
        resolve(&body, "outer"),
        Some(&HandleValue::Prop(DataValue::String("outside".into())))
    );
}

#[test]
fn absent_optional_props_omit_the_attribute_at_the_tree_pass() {
    let body = render(
        "<ui-item top='$absent' child='$absent.child' nested='$object.missing' dashed='$dash-root'></ui-item>",
        json!({"properties": {
            "absent": {"properties": {"child": {}}},
            "object": {"properties": {"missing": {}}}, "dash-root": {}
        }}),
        json!({"object": {}}),
    );
    for name in ["top", "child", "nested", "dashed"] {
        assert_eq!(
            resolve(&body, name),
            Some(&HandleValue::OmitAttribute),
            "{name}"
        );
    }
}

#[test]
fn boolean_and_absent_conditions_give_keep_or_remove_results() {
    let mut engine = Engine::new();
    let schema: PropSchema =
        from_value(json!({"properties": {"visible": {"type": "boolean"}}})).unwrap();
    engine
        .compile("body", "<i MOKLY-IF='$visible'></i>", &schema)
        .unwrap();
    for (props, keep) in [
        (json!({"visible": true}), true),
        (json!({"visible": false}), false),
        (json!({}), false),
    ] {
        let body = engine.render("body", &from_value(props).unwrap()).unwrap();
        assert_eq!(
            resolve(&body, "MOKLY-IF"),
            Some(&HandleValue::Condition(keep))
        );
    }
}

#[test]
fn leaves_dollars_in_non_paths_and_reserved_attributes_as_text() {
    let source = concat!(
        "<ui-item prop='$$x' other='$x suffix' to=\"$x\" mokly-instance=\"$x\" fragment='$x' ",
        "slot='$x' mokly-viewport='$x'></ui-item>",
        "<i prop='$x' other='$$x'></i><mokly-slot prop='$x'></mokly-slot>",
        "<!-- <ui-item prop='$x'> --><style><ui-item prop='$x'></style>",
        "<{{ name }} prop='$x'></{{ name }}>",
        "<ui-item mokly-{{ suffix }}=\"$x\"></ui-item>"
    );
    let body = render(
        source,
        json!({"properties": {"x": {}}}),
        json!({"name": "ui-other", "suffix": "title", "x": "typed"}),
    );
    assert_eq!(
        resolve(&body, "mokly-title"),
        Some(&HandleValue::Prop(DataValue::String("typed".into())))
    );
    let (_, token) = attribute(&body, "mokly-title");
    let value = format!("mokly-title=\"{token}\"");
    let expected = source.replace("mokly-{{ suffix }}=\"$x\"", &value);
    assert_eq!(body.text, expected.replace("{{ name }}", "ui-other"));
}

#[test]
fn repeated_renders_reuse_handle_text_with_independent_values() {
    let source = concat!(
        "{% macro item(value) %}<ui-item prop='$value'></ui-item>{% endmacro %}",
        "{% if discard %}{% set discarded = item(42) %}{% endif %}{{ item(v) }}"
    );
    let mut engine = Engine::new();
    let schema: PropSchema = from_value(json!({"properties": {"v": {}}})).unwrap();
    engine.compile("body", source, &schema).unwrap();
    let first = engine
        .render(
            "body",
            &from_value(json!({"discard": false, "v": true})).unwrap(),
        )
        .unwrap();
    let second = engine
        .render(
            "body",
            &from_value(json!({"discard": true, "v": null})).unwrap(),
        )
        .unwrap();
    assert_eq!(first.text, second.text);
    assert_eq!(first.spans, second.spans);
    assert_eq!(
        resolve(&first, "prop"),
        Some(&HandleValue::Prop(DataValue::Boolean(true)))
    );
    assert_eq!(
        resolve(&second, "prop"),
        Some(&HandleValue::Prop(DataValue::Null))
    );
}

#[test]
fn text_equal_to_a_handle_keeps_its_literal_meaning_inside_a_macro() {
    let source = concat!(
        "<!-- __mokly -->",
        "{% macro fields(value, text) %}<ui-item data='$value' literal='{{ text }}'></ui-item>{% endmacro %}",
        "{{ fields(123, text) }}"
    );
    let mut engine = Engine::new();
    let schema: PropSchema = from_value(json!({"properties": {"text": {}}})).unwrap();
    engine.compile("body", source, &schema).unwrap();
    let first = engine
        .render("body", &from_value(json!({"text": "ordinary"})).unwrap())
        .unwrap();
    let (_, token) = attribute(&first, "data");
    let (private, _) = token.split_once(':').unwrap();
    assert!(!source.contains(private));
    let body = engine
        .render("body", &from_value(json!({"text": token})).unwrap())
        .unwrap();
    assert_eq!(attribute(&body, "data").1, token);
    assert_eq!(
        resolve(&body, "data"),
        Some(&HandleValue::Prop(from_value(json!(123)).unwrap()))
    );
    let (literal_start, literal) = attribute(&body, "literal");
    assert_eq!(literal, token.replace('>', "&gt;"));
    assert_eq!(body.handles.resolve(token, literal_start), None);
}

#[test]
fn handles_in_raw_blocks_and_on_computed_attribute_names_keep_their_values() {
    let source = concat!(
        "{% raw %}<ui-item raw='$value'>{{ braces }}</ui-item>{% endraw %}",
        "<ui-item {{ name }}='$value'></ui-item>",
        "<{{ tag }} mokly-if='$show'></{{ tag }}>"
    );
    let body = render(
        source,
        json!({"properties": {"value": {}, "show": {"type": "boolean"}}}),
        json!({"value": true, "name": "computed", "show": true, "tag": "i"}),
    );
    assert!(body.text.contains(">{{ braces }}</ui-item>"));
    for name in ["raw", "computed"] {
        assert_eq!(
            resolve(&body, name),
            Some(&HandleValue::Prop(DataValue::Boolean(true))),
            "{name}"
        );
    }
    assert_eq!(
        resolve(&body, "mokly-if"),
        Some(&HandleValue::Condition(true))
    );
}

#[test]
fn character_references_keep_their_decoded_attribute_value() {
    let body = render(
        "<ui-item prop='&#36;is&#45;ready' mokly-if='&#36;is-ready'></ui-item>",
        json!({"properties": {"is-ready": {"type": "boolean"}}}),
        json!({"is-ready": true}),
    );
    assert_eq!(
        resolve(&body, "prop"),
        Some(&HandleValue::Prop(DataValue::Boolean(true)))
    );
    assert_eq!(
        resolve(&body, "mokly-if"),
        Some(&HandleValue::Condition(true))
    );
}
