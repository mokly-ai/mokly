//! Discovery and render diagnostics for value paths.

use mokly_model::data::{DataValue, Props};
use mokly_model::prop_schema::PropSchema;
use serde_json::{from_value, json};

use crate::engine::Engine;
use crate::error::TemplateError;
use crate::rendered::HandleValue;

#[test]
fn keyword_props_supply_value_paths_and_conditions() {
    for name in ["none", "True", "not"] {
        let source = format!("<ui-item flag='${name}' mokly-if='${name}'></ui-item>");
        let schema = from_value(json!({"properties": {name: {"type": "boolean"}}})).unwrap();
        let props = from_value(json!({name: true})).unwrap();
        let mut engine = Engine::new();
        let result = engine
            .compile("body", &source, &schema)
            .map(|_| ())
            .and_then(|()| engine.render("body", &props));
        let actual = result
            .as_ref()
            .map(|body| {
                body.handles
                    .sites()
                    .map(|(offset, token)| body.handles.resolve(token, offset))
                    .collect::<Vec<_>>()
            })
            .map_err(ToString::to_string);
        assert_eq!(
            actual,
            Ok(vec![
                Some(&HandleValue::Prop(DataValue::Boolean(true))),
                Some(&HandleValue::Condition(true)),
            ]),
            "{name}"
        );
    }
}

#[test]
fn reads_a_dotted_path_with_a_keyword_root() {
    let mut engine = Engine::new();
    let schema = from_value(json!({"properties": {"none": {"properties": {"x": {}}}}})).unwrap();
    let props = from_value(json!({"none": {"x": "Ready"}})).unwrap();
    let source = "{{none.x}}<ui-item label='$none.x'></ui-item>";
    let result = engine
        .compile("body", source, &schema)
        .map(|_| ())
        .and_then(|()| engine.render("body", &props));
    assert!(result.is_ok(), "{result:?}");
    let body = result.unwrap();
    assert_eq!(body.text.split('<').next(), Some("Ready"));
    let (offset, token) = body.handles.sites().next().unwrap();
    assert_eq!(
        body.handles.resolve(token, offset),
        Some(&HandleValue::Prop(DataValue::String("Ready".into())))
    );
}

#[test]
fn reads_nested_keys_in_component_attributes_and_conditions() {
    let schema = from_value(json!({"properties": {
        "view": {"properties": {"_visible": {"type": "boolean"}}},
        "sizes": {"properties": {"2xl": {"type": "string"}}},
        "ranks": {"properties": {"1": {"type": "string"}}}
    }}))
    .unwrap();
    let props = from_value(json!({
        "view": {"_visible": true}, "sizes": {"2xl": "Large"}, "ranks": {"1": "First"}
    }))
    .unwrap();
    let mut engine = Engine::new();
    let sources = [
        "<ui-item flag='$view._visible'></ui-item>",
        "<i mokly-if='$view._visible'></i>",
        "<ui-item label='$sizes.2xl'></ui-item>",
        "<ui-item label='$ranks.1'></ui-item>",
    ];
    let rendered = sources.map(|source| {
        engine
            .compile("body", source, &schema)
            .map(|_| ())
            .and_then(|()| engine.render("body", &props))
    });
    let actual = rendered.each_ref().map(|result| {
        result
            .as_ref()
            .map(|body| {
                body.handles
                    .sites()
                    .map(|(offset, token)| body.handles.resolve(token, offset))
                    .collect::<Vec<_>>()
            })
            .map_err(ToString::to_string)
    });
    assert_eq!(
        actual,
        [
            Ok(vec![Some(&HandleValue::Prop(DataValue::Boolean(true)))]),
            Ok(vec![Some(&HandleValue::Condition(true))]),
            Ok(vec![Some(&HandleValue::Prop(DataValue::String(
                "Large".into()
            )))]),
            Ok(vec![Some(&HandleValue::Prop(DataValue::String(
                "First".into()
            )))]),
        ]
    );
}

#[test]
fn discovery_rejects_unknown_value_paths_even_in_a_dead_branch() {
    let mut engine = Engine::new();
    let schema: PropSchema =
        from_value(json!({"properties": {"item": {}, "dash-name": {}}})).unwrap();
    for path in ["missing", "range", "item.missing", "dash-name.missing"] {
        let source = format!("🙂\n{{% if false %}}<ui-item prop='${path}'></ui-item>{{% endif %}}");
        let error = engine.compile("body", &source, &schema).unwrap_err();
        assert!(
            matches!(error, TemplateError::Props { .. }),
            "{path}: {error}"
        );
        assert_eq!(error.offset(), source.find("prop="), "{path}");
    }
}

#[test]
fn discovery_requires_a_value_path_and_an_exact_boolean_condition_schema() {
    let mut engine = Engine::new();
    let schema: PropSchema = from_value(json!({"properties": {
        "show": {"type": "boolean"}, "nullable": {"type": ["null", "boolean"]},
        "choice": {"enum": [true]}, "group": {"properties": {"child": {"type": "number"}}},
        "details": {"anyOf": [
            {"properties": {"show": {"type": "boolean"}}},
            {"properties": {"show": {"type": "number"}}}
        ]}
    }}))
    .unwrap();
    for attribute in [
        "mokly-if",
        "mokly-if='ok'",
        "mokly-if='$show text'",
        "mokly-if='$$show'",
        "mokly-if='{{ show }}'",
        "mokly-if='$nullable'",
        "mokly-if='$choice'",
        "mokly-if='$group.child'",
        "mokly-if='$details.show'",
    ] {
        let source = format!("🙂\n<i {attribute}></i>");
        let error = engine.compile("body", &source, &schema).unwrap_err();
        assert!(
            matches!(error, TemplateError::Props { .. }),
            "{attribute}: {error}"
        );
        assert_eq!(error.offset(), source.find("mokly-if"), "{attribute}");
    }
}

#[test]
fn discovery_counts_only_prop_roots_used_by_value_paths() {
    let source = concat!(
        "<ui-item a='$one.nested' b='$dash-root' mokly-if='$group.show'></ui-item>",
        "{% for unused in rows %}<ui-item a='$unused.field'></ui-item>{% endfor %}"
    );
    let schema: PropSchema = from_value(json!({"properties": {
        "one": {"properties": {"nested": {}}}, "dash-root": {},
        "group": {"properties": {"show": {"type": "boolean"}}}, "rows": {}, "unused": {}
    }}))
    .unwrap();
    let mut engine = Engine::new();
    let result = engine.compile("body", source, &schema).unwrap();
    let reads: Vec<_> = result.read_props.iter().map(String::as_str).collect();
    assert_eq!(reads, ["dash-root", "group", "one", "rows"]);
    let references: Vec<_> = result
        .free_names
        .iter()
        .map(|name| name.path.join("."))
        .collect();
    assert_eq!(
        references,
        ["one.nested", "dash-root", "group.show", "rows"]
    );
}

#[test]
fn undefined_loop_paths_fail_at_the_authored_attribute() {
    let mut engine = Engine::new();
    for path in ["row.missing", "row.missing.child"] {
        let source = format!(
            "🙂\n{{% for row in [{{}}] %}}<ui-item prop='${path}'></ui-item>{{% endfor %}}"
        );
        engine
            .compile("body", &source, &PropSchema::default())
            .unwrap();
        let error = engine.render("body", &Props::new()).unwrap_err();
        assert!(
            matches!(error, TemplateError::Props { .. }),
            "{path}: {error}"
        );
        assert_eq!(error.offset(), source.find("prop="), "{path}");
    }
}

#[test]
fn non_boolean_local_conditions_fail_at_the_authored_attribute_in_a_macro() {
    let mut engine = Engine::new();
    for expr in ["false | string", "0", "none", "{}.missing"] {
        let source = format!(
            "🙂\n{{% macro gated(value) %}}<i mokly-if='$value'></i>{{% endmacro %}}{{{{ gated({expr}) }}}}"
        );
        engine
            .compile("body", &source, &PropSchema::default())
            .unwrap();
        let error = engine.render("body", &Props::new()).unwrap_err();
        assert!(
            matches!(error, TemplateError::Props { .. }),
            "{expr}: {error}"
        );
        assert_eq!(error.offset(), source.find("mokly-if"), "{expr}");
    }
}

#[test]
fn a_callable_has_no_json_value_to_pass() {
    let source = "{% macro word() %}example{% endmacro %}<ui-item prop='$word'></ui-item>";
    let mut engine = Engine::new();
    engine
        .compile("body", source, &PropSchema::default())
        .unwrap();
    let error = engine.render("body", &Props::new()).unwrap_err();
    assert!(matches!(error, TemplateError::Props { .. }), "{error}");
    assert_eq!(error.offset(), source.find("prop="));
}

#[test]
fn computed_reserved_names_read_paths_only_for_conditions() {
    let mut engine = Engine::new();
    let source = "{% set row = {} %}<ui-item {{ name }}='$row.missing.child'></ui-item>";
    engine
        .compile("link", source, &PropSchema::default())
        .unwrap();
    let props: Props = from_value(json!({"name": "to"})).unwrap();
    let rendered = engine.render("link", &props).unwrap();
    assert_eq!(
        rendered.text,
        "<ui-item to=\"$row.missing.child\"></ui-item>"
    );

    let source = "<ui-item {{ name }}='$visible'></ui-item>";
    let schema =
        from_value(json!({"properties": {"visible": {"type": ["boolean", "null"]}}})).unwrap();
    engine.compile("condition", source, &schema).unwrap();
    let props = from_value(json!({"name": "mokly-if", "visible": true})).unwrap();
    let error = engine.render("condition", &props).unwrap_err();
    assert!(matches!(error, TemplateError::Props { .. }), "{error}");
    assert_eq!(error.offset(), source.find("{{ name }}"));
}
