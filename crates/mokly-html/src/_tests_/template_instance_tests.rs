//! Template values and authored positions at the component invocation boundary.

use std::sync::Arc;

use mokly_model::data::{DataValue, Props};
use mokly_model::material::props_key;
use mokly_model::usage::{CatalogueUsage, ComponentSourceLocation};
use mokly_model::wire_decode;
use serde_json::json;
use unimock::{MockFn, Unimock, matching};

use crate::composition::HtmlComposer;
use crate::fragment::{Fragment, FragmentRendererMock};

use super::support;
use super::template_composition_tests::{compose, compose_with, prepare};

const ROW: &str = r#"---
title: Row
element: ui-row
propSchema:
  type: object
  additionalProperties: false
  properties:
    row:
      type: object
      additionalProperties: false
      properties:
        id: { type: string }
        done: { type: boolean }
      required: [id, done]
  required: [row]
props: { row: { id: saved, done: false } }
slots: [children]
---
<section>{{ row.id }}<slot></slot></section>"#;

#[test]
fn loop_values_reach_components_and_lazy_slots_with_their_authored_sites() {
    let leaf = ROW.replace("ui-row", "ui-leaf");
    let catalogue = prepare(&[
        (
            "home.screen.html",
            r#"---
title: Home
props: { rows: [{ id: first, done: true }, { id: second, done: false }] }
---
{% for row in rows %}
  <ui-row row="$row" mokly-instance="row-{{ row.id }}">
    <ui-leaf row="$row" mokly-instance="child-{{ row.id }}" mokly-if="$row.done"></ui-leaf>
  </ui-row>
{% endfor %}"#,
        ),
        ("row.component.html", ROW),
        ("leaf.component.html", &leaf),
    ]);
    let composed = compose(&catalogue, "home").unwrap();
    let CatalogueUsage::Ready { mut instances, .. } = composed.usage else {
        panic!("expected component instances");
    };
    instances.sort_by(|a, b| a.id.cmp(&b.id));
    let actual: Vec<_> = instances
        .into_iter()
        .map(|record| {
            (
                record.id,
                record.source.unwrap(),
                wire_decode::decode(&record.props).unwrap(),
                record.props_key,
            )
        })
        .collect();
    let first: Props = serde_json::from_value(json!({"row":{"id":"first","done":true}})).unwrap();
    let second: Props =
        serde_json::from_value(json!({"row":{"id":"second","done":false}})).unwrap();
    let source = |line, column| ComponentSourceLocation {
        path: "specs/home.screen.html".into(),
        line,
        column,
    };
    assert_eq!(
        actual,
        [
            (
                "child-first".into(),
                source(7, 5),
                first.clone(),
                props_key(&first)
            ),
            (
                "row-first".into(),
                source(6, 3),
                first.clone(),
                props_key(&first)
            ),
            (
                "row-second".into(),
                source(6, 3),
                second.clone(),
                props_key(&second)
            ),
        ]
    );
}

const LOOP_WITH_DEFAULT_IDS: &str = r#"{% for row in range(3) %}
  <ui-note></ui-note>
{% endfor %}"#;

const LOOP_WITH_EXPLICIT_IDS: &str = r#"{% for row in [{"id": "first"}, {"id": "second"}] %}
  <ui-note mokly-instance="row-{{ row.id }}"></ui-note>
{% endfor %}"#;

fn assert_loop_instances(
    body: &str,
    (line, column): (u64, u64),
    ids: &[&str],
    numbered_ids: &[&str],
) {
    let catalogue = support::prepared_html(body, "<p>Note</p>");
    let document = compose(&catalogue, "home").unwrap();
    let CatalogueUsage::Ready { mut instances, .. } = document.usage else {
        panic!("expected component instances");
    };
    instances.sort_by_key(|instance| instance.order);
    let actual_ids: Vec<_> = instances
        .iter()
        .map(|instance| instance.id.as_str())
        .collect();
    assert_eq!(actual_ids, ids);
    let site = ComponentSourceLocation {
        path: "specs/home.screen.html".into(),
        line,
        column,
    };
    for instance in instances {
        assert_eq!(instance.source.as_ref(), Some(&site), "{}", instance.id);
    }

    let actual_warnings: Vec<_> = document
        .warnings
        .iter()
        .map(|warning| {
            (
                warning.code,
                warning.printed_subject(),
                warning.message.joined(),
            )
        })
        .collect();
    let expected_warnings: Vec<_> = numbered_ids
        .iter()
        .map(|id| {
            (
                "instance-numbered",
                "entry \"home\"".into(),
                format!(
                    "component \"note\" instance \"{id}\" at \"specs/home.screen.html\":{line}:{column} has a numbered id; give the use a mokly-instance that is unique in its input scope"
                ),
            )
        })
        .collect();
    assert_eq!(actual_warnings, expected_warnings);
}

#[test]
fn a_loop_numbers_repeated_ids_and_warns_at_the_authored_element() {
    assert_loop_instances(
        LOOP_WITH_DEFAULT_IDS,
        (5, 3),
        &["note", "note-2", "note-3"],
        &["note-2", "note-3"],
    );
}

#[test]
fn a_loop_uses_unique_explicit_ids_without_warnings() {
    assert_loop_instances(
        LOOP_WITH_EXPLICIT_IDS,
        (5, 3),
        &["row-first", "row-second"],
        &[],
    );
}

#[test]
fn a_macro_loop_uses_the_same_numbered_and_explicit_ids() {
    for (body, ids, numbered) in [
        (
            LOOP_WITH_DEFAULT_IDS,
            &["note", "note-2", "note-3"][..],
            &["note-2", "note-3"][..],
        ),
        (
            LOOP_WITH_EXPLICIT_IDS,
            &["row-first", "row-second"][..],
            &[][..],
        ),
    ] {
        let body = format!("{{% macro rows() %}}\n{body}\n{{% endmacro %}}\n{{{{ rows() }}}}");
        assert_loop_instances(&body, (9, 4), ids, numbered);
    }
}

#[test]
fn a_saved_slot_keeps_variant_props_and_maps_its_yaml_source() {
    let (front, body) = ROW.split_once("\n---\n").unwrap();
    let row = format!(
        r#"{front}
variants:
  - slug: demo
    title: Demo
    props: {{ row: {{ id: variant, done: true }} }}
    slots:
      children: |
        {{% for child in [row] %}}
        <ui-leaf row="$child" mokly-if="$child.done"></ui-leaf>
        {{% endfor %}}
---
{body}"#
    );
    let leaf = ROW.replace("ui-row", "ui-leaf");
    let catalogue = prepare(&[("row.component.html", &row), ("leaf.component.html", &leaf)]);
    let document = compose(&catalogue, "row/demo").unwrap();
    let CatalogueUsage::Ready { instances, .. } = document.usage else {
        panic!("expected component instances");
    };
    assert_eq!(instances.len(), 1);
    let record = &instances[0];
    assert_eq!(record.component_id, "leaf");
    assert_eq!(
        record.source,
        Some(ComponentSourceLocation {
            path: "specs/row.component.html".into(),
            line: 25,
            column: 9,
        })
    );
    let props: Props = serde_json::from_value(json!({"row":{"id":"variant","done":true}})).unwrap();
    assert_eq!(wire_decode::decode(&record.props).unwrap(), props);
    assert_eq!(record.props_key, props_key(&props));
}

#[test]
fn a_loop_value_reaches_the_javascript_fragment_request_unchanged() {
    let catalogue = support::prepared(
        r#"{% for value in [label] %}<ui-js label="$value"></ui-js>{% endfor %}"#,
    );
    let expected: Props = serde_json::from_value(json!({"label":"Supplier"})).unwrap();
    let fragments = Arc::new(Unimock::new(
        FragmentRendererMock::render
            .next_call(matching!(_))
            .answers(&|_, request| {
                assert_eq!(request.props["label"], DataValue::String("Supplier".into()));
                Ok(Fragment {
                    html: "<p>JavaScript</p>".into(),
                    ..Default::default()
                })
            }),
    ));
    let document = compose_with(&catalogue, "home", HtmlComposer { fragments }).unwrap();
    let CatalogueUsage::Ready { instances, .. } = document.usage else {
        panic!("expected component instances");
    };
    assert_eq!(instances.len(), 1);
    assert_eq!(wire_decode::decode(&instances[0].props).unwrap(), expected);
    assert_eq!(instances[0].props_key, props_key(&expected));
}
