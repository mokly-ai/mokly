//! Render identity and handle values at document composition.

use std::cell::Cell;

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_catalogue::template_render::RenderedBody;
use mokly_model::data::{DataValue, Props};
use mokly_model::prop_schema::PropSchema;

use crate::parse_result::ParsedBody;
use crate::tree::{Node, walk};
use crate::{parse_cache, serialize};

use super::template_composition_tests::{compose, prepare};

fn render(catalogue: &PreparedCatalogue, path: &str, props: &Props) -> RenderedBody {
    catalogue
        .render_template(&catalogue.templates[path], &PropSchema::default(), props)
        .unwrap()
}

fn element_position(tree: &[Node], tag: &str) -> (usize, usize) {
    walk(tree)
        .find_map(|node| match node {
            Node::Element(element) if element.name == tag => element.source.as_ref(),
            _ => None,
        })
        .map(|source| (source.line, source.column))
        .unwrap()
}

#[test]
fn equal_text_reuses_the_tree_with_current_handle_values() {
    let catalogue = prepare(&[
        (
            "team.screen.html",
            r#"---
title: Team
props: { member: { name: Ada } }
variants: [{slug: other, title: Other, props: {member: {name: Lin}}}]
---
<ui-member member="$member"></ui-member>"#,
        ),
        (
            "member.component.html",
            r#"---
title: Member
element: ui-member
propSchema:
  type: object
  additionalProperties: false
  required: [member]
  properties:
    member:
      type: object
      additionalProperties: false
      required: [name]
      properties: { name: { type: string } }
props: { member: { name: Example } }
---
<p>{{ member.name }}</p>"#,
        ),
    ]);
    let props = |name: &str| {
        Props::from([(
            "member".into(),
            DataValue::Object(Props::from([(
                "name".into(),
                DataValue::String(name.into()),
            )])),
        )])
    };
    let first = render(&catalogue, "team", &props("Ada"));
    let second = render(&catalogue, "team", &props("Lin"));
    let template = &catalogue.templates["team"];
    assert_eq!(first.text, second.text);
    let key = template.parse_key(&first);
    assert_eq!(key, template.parse_key(&second));

    let first = compose(&catalogue, "team").unwrap();
    let second = compose(&catalogue, "team/other").unwrap();
    assert!(serialize::html(&first.tree).contains("<p>Ada</p>"));
    assert!(serialize::html(&second.tree).contains("<p>Lin</p>"));
    let reparsed = Cell::new(false);
    parse_cache::shared().register(key).wait(&|| {
        reparsed.set(true);
        ParsedBody {
            outcome: Ok(Vec::new()),
            repairs: Vec::new(),
        }
    });
    assert!(!reparsed.get(), "composition did not cache the shared body");
}

#[test]
fn equal_text_from_different_branches_keeps_both_locations() {
    let catalogue = prepare(&[(
        "summary.screen.html",
        r#"---
title: Summary
props: { alternate: false }
variants: [{slug: other, title: Other, props: {alternate: true}}]
---
{% if alternate -%}
  <span>same</span>
{%- else -%}
  <span>same</span>
{%- endif %}"#,
    )]);
    let props = |value| Props::from([("alternate".into(), DataValue::Boolean(value))]);
    let first = render(&catalogue, "summary", &props(false));
    let second = render(&catalogue, "summary", &props(true));
    let template = &catalogue.templates["summary"];
    assert_eq!(first.text, "<span>same</span>");
    assert_eq!(first.text, second.text);
    assert_ne!(template.parse_key(&first), template.parse_key(&second));

    let first = compose(&catalogue, "summary").unwrap();
    let second = compose(&catalogue, "summary/other").unwrap();
    assert_eq!(element_position(&first.tree, "span"), (9, 3));
    assert_eq!(element_position(&second.tree, "span"), (7, 3));
}

#[test]
fn equal_renders_after_a_source_edit_keep_the_new_locations() {
    let original = prepare(&[(
        "summary.screen.html",
        "---\ntitle: Summary\n---\n<span>same</span>",
    )]);
    let moved = prepare(&[(
        "summary.screen.html",
        "---\ntitle: Summary\n# Changed\n---\n<span>same</span>",
    )]);
    let first = compose(&original, "summary").unwrap();
    let second = compose(&moved, "summary").unwrap();
    assert_eq!(element_position(&first.tree, "span"), (4, 1));
    assert_eq!(element_position(&second.tree, "span"), (5, 1));
}

#[test]
fn a_saved_slot_hit_keeps_the_location_in_its_yaml_scalar() {
    let source = r#"---
title: Note
element: ui-note
propSchema: {type: object, additionalProperties: false, properties: {}}
slots: [children]
variants:
  - slug: filled
    title: Filled
    props: {}
    slots:
      children: |
        <strong>Slot</strong>
---
<slot></slot>"#;
    let original = prepare(&[("note.component.html", source)]);
    let first = compose(&original, "note/filled").unwrap();
    let hit = compose(&original, "note/filled").unwrap();
    assert_eq!(hit.tree, first.tree);
    assert_eq!(element_position(&hit.tree, "strong"), (12, 9));

    let moved = source.replace("title: Note", "title: Note\n# Changed");
    let moved = prepare(&[("note.component.html", &moved)]);
    let fresh = compose(&moved, "note/filled").unwrap();
    assert_eq!(element_position(&fresh.tree, "strong"), (13, 9));
}

#[test]
fn separates_literal_text_from_verified_handle_sites() {
    let catalogue = prepare(&[(
        "status.screen.html",
        "---\ntitle: Status\nprops: {shown: true}\n---\n<p mokly-if='$shown'>Ready</p>",
    )]);
    let verified = render(
        &catalogue,
        "status",
        &Props::from([("shown".into(), DataValue::Boolean(true))]),
    );
    let literal = RenderedBody {
        text: verified.text.clone(),
        spans: verified.spans.clone(),
        handles: Default::default(),
    };
    let template = &catalogue.templates["status"];
    assert_ne!(template.parse_key(&verified), template.parse_key(&literal));
}

const NESTED_PATH_PROPS: &str = concat!(
    "---\ntitle: Status\nprops: { alternate: false, details: { größe: true, 'key&copy;': true } }\n",
    "propSchema:\n  type: object\n  additionalProperties: false\n  properties:\n",
    "    alternate: { type: boolean }\n    details:\n      type: object\n",
    "      additionalProperties: false\n      properties:\n",
    "        größe: { type: boolean }\n        'key&copy;': { type: boolean }\n---\n"
);

#[test]
fn declared_nested_keys_survive_html_attribute_decoding() {
    let source = format!(
        r#"{NESTED_PATH_PROPS}<span mokly-if="$details.größe">Large</span><span mokly-if="$details.key&amp;copy;">Ready</span>"#
    );
    let catalogue = prepare(&[("status.screen.html", &source)]);
    let result = compose(&catalogue, "status")
        .map(|document| {
            serialize::html(&document.tree).contains("<span>Large</span><span>Ready</span>")
        })
        .map_err(|error| error.to_string());

    assert_eq!(result, Ok(true));
}

#[test]
fn a_macro_can_emit_equal_html_with_different_authored_paths() {
    let source = format!(
        r#"{NESTED_PATH_PROPS}{{% macro badge() %}}{{% if alternate %}}<span mokly-if="$details.größe">Ready</span>{{% else %}}<span mokly-if="$details.key&amp;copy;">Ready</span>{{% endif %}}{{% endmacro %}}{{{{ badge() }}}}"#
    );
    let catalogue = prepare(&[("status.screen.html", &source)]);
    let template = &catalogue.templates["status"];
    let props = |alternate| {
        Props::from([
            ("alternate".into(), DataValue::Boolean(alternate)),
            (
                "details".into(),
                DataValue::Object(Props::from([
                    ("größe".into(), DataValue::Boolean(true)),
                    ("key&copy;".into(), DataValue::Boolean(true)),
                ])),
            ),
        ])
    };
    let first = render(&catalogue, "status", &props(true));
    let second = render(&catalogue, "status", &props(false));

    assert_eq!(first.text, second.text);
    assert_eq!(first.spans, second.spans);
    for (body, expected) in [(&first, "$details.größe"), (&second, "$details.key&copy;")] {
        let (offset, token) = body.handles.sites().next().unwrap();
        assert_eq!(body.handles.authored_path(token, offset), Some(expected));
    }
    assert_ne!(template.parse_key(&first), template.parse_key(&second));
}
