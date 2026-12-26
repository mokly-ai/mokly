//! Template-generated tag names at the composition boundary.

use crate::diagnostic_code::Code;
use crate::serialize;

use super::template_composition_tests::{compose, prepare};
use super::template_diagnostic_tests::assert_diagnostic;

const CARD: &str = "---\ntitle: Card\nelement: ui-card\npropSchema: {type: object, additionalProperties: false}\nslots: [children]\n---\n<aside><slot></slot></aside>";

#[test]
fn a_computed_tag_name_can_render_html_but_cannot_call_a_component() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\nprops: {tag: div}\n",
                "variants: [{slug: computed, title: Computed, props: {tag: ui-card}}]\n---\n",
                "  <{{ tag }}>Ready</{{ tag }}>"
            ),
        ),
        ("card.component.html", CARD),
    ]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<div>Ready</div>"), "{html}");
    assert_diagnostic(
        &compose(&catalogue, "home/computed").unwrap_err(),
        Code::HtmlElement,
        "a hyphenated element name must be literal",
        ("specs/home.screen.html", 6, 4),
    );
}

#[test]
fn a_capture_cannot_turn_a_computed_name_into_a_literal_call() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\nprops: {tag: div}\n",
                "variants: [{slug: computed, title: Computed, props: {tag: ui-card}}]\n---\n",
                "{% macro cards() %}<ui-card>Literal</ui-card><{{ tag }}>Computed</{{ tag }}>{% endmacro %}\n",
                "{{ cards() | replace('Literal', 'Captured') }}"
            ),
        ),
        ("card.component.html", CARD),
    ]);
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(document.components, ["card"]);
    let html = serialize::html(&document.tree);
    assert!(html.contains("Captured"), "{html}");
    assert!(html.contains("<div>Computed</div>"), "{html}");
    assert_diagnostic(
        &compose(&catalogue, "home/computed").unwrap_err(),
        Code::HtmlElement,
        "a hyphenated element name must be literal",
        ("specs/home.screen.html", 7, 1),
    );
}

#[test]
fn a_capture_cannot_choose_a_component_name_with_a_statement() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\nprops: {call_card: false}\n",
                "variants: [{slug: computed, title: Computed, props: {call_card: true}}]\n---\n",
                "{% macro cards() %}<ui-card></ui-card>",
                "<{% if call_card %}ui-card{% else %}div{% endif %}>Selected",
                "</{% if call_card %}ui-card{% else %}div{% endif %}>{% endmacro %}\n",
                "{{ cards() }}"
            ),
        ),
        ("card.component.html", CARD),
    ]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<div>Selected</div>"), "{html}");
    assert_diagnostic(
        &compose(&catalogue, "home/computed").unwrap_err(),
        Code::HtmlElement,
        "a hyphenated element name must be literal",
        ("specs/home.screen.html", 7, 1),
    );
}

#[test]
fn a_filter_cannot_introduce_a_new_custom_name_in_captured_markup() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\n---\n",
                "{% macro markup() %}<div></div>{% endmacro %}\n",
                "{{ markup() | replace('div', 'ui-card') }}"
            ),
        ),
        ("card.component.html", CARD),
    ]);
    assert_diagnostic(
        &compose(&catalogue, "home").unwrap_err(),
        Code::HtmlElement,
        "a hyphenated element name must be literal",
        ("specs/home.screen.html", 5, 1),
    );
}

#[test]
fn a_computed_custom_element_in_a_saved_slot_names_the_yaml_expression() {
    let catalogue = prepare(&[(
        "note.component.html",
        r#"---
title: Note
element: ui-note
propSchema: {type: object, additionalProperties: false}
slots: [children]
variants:
  - slug: saved
    title: Saved
    props: {}
    slots:
      children: |
        <{{ 'unknown-widget' }}></{{ 'unknown-widget' }}>
---
<slot></slot>"#,
    )]);
    assert_diagnostic(
        &compose(&catalogue, "note/saved").unwrap_err(),
        Code::HtmlElement,
        "a hyphenated element name must be literal",
        ("specs/note.component.html", 12, 10),
    );
}

#[test]
fn the_component_name_rule_allows_computed_mokly_wrappers() {
    let catalogue = prepare(&[(
        "home.screen.html",
        "---\ntitle: Home\n---\n<mo{{ 'kly' }}-ignore id=stamp><p>Ready</p></mokly-ignore>",
    )]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<p>Ready</p>"), "{html}");
}
