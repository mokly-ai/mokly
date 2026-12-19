//! A split text element can leave a component path unread.

use mokly_catalogue::template_render::HandleValue;
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;

use crate::composition::Composed;
use crate::diagnostic_code::Code;
use crate::error::{HtmlError, Result};
use crate::serialize;
use crate::template_composition_tests::{compose, prepare};
use crate::tree::{Node, walk};

const LABEL: &str = concat!(
    "---\ntitle: Label\nelement: ui-label\npropSchema:\n  type: object\n",
    "  additionalProperties: false\n  properties: {text: {type: string}}\n",
    "---\n<b>{{ text }}</b>"
);

#[test]
fn an_unread_path_error_in_a_split_region_stays_in_its_handle() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\n---\n",
                "<textarea>{% if true %}</textarea>",
                "<ui-label mokly-viewport='mobile' text='$missing'></ui-label>",
                "{% else %}Raw</textarea>{% endif %}"
            ),
        ),
        ("label.component.html", LABEL),
    ]);
    let html = serialize::html(&compose(&catalogue, "home").unwrap().tree);
    assert!(html.contains("<textarea></textarea></body>"), "{html}");
    let template = &catalogue.templates["home"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    let (start, token) = body.handles.sites().next().unwrap();
    assert_eq!(body.handles.authored_path(token, start), Some("$missing"));
    assert_eq!(
        body.handles.resolve(token, start),
        Some(&HandleValue::DeferredError {
            offset: template.body.find("text=").unwrap(),
            reason: "value path is undefined".into(),
        })
    );
}

#[test]
fn raw_text_keeps_authored_attribute_quotes() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\n---\n",
                "{% set label = 'Ready' %}<style>{% if false %}</style>{% else %}",
                "<ui-label text='$label' title='{{ 'A/B' }}'></ui-label></style>{% endif %}"
            ),
        ),
        ("label.component.html", LABEL),
    ]);
    let body = catalogue
        .render_template(
            &catalogue.templates["home"],
            &PropSchema::default(),
            &Props::default(),
        )
        .unwrap();
    assert_eq!(
        body.text.trim(),
        "<style><ui-label text='$label' title='A/B'></ui-label></style>"
    );
}

fn diagnostic(result: Result<Composed>) -> Option<(Code, String, usize, usize, String)> {
    let error = result.err()?;
    let location = error.location()?;
    let mut source = &error;
    while let HtmlError::Attempt { source: inner, .. } | HtmlError::Located { source: inner, .. } =
        source
    {
        source = inner;
    }
    let HtmlError::Invalid { code, message, .. } = source else {
        panic!("{error:?}");
    };
    Some((
        *code,
        location.path.clone(),
        location.line,
        location.column,
        message.joined(),
    ))
}

#[test]
fn a_saved_slot_path_reports_its_yaml_location_only_when_read() {
    let fragment = concat!(
        "<textarea>{% if show %}</textarea>{% endif %}",
        "<ui-label text='$missing'></ui-label>",
        "{% if not show %}</textarea>{% endif %}"
    );
    let panel = format!(
        r#"---
title: Panel
element: ui-panel
propSchema: {{type: object, additionalProperties: false, properties: {{show: {{type: boolean}}}}}}
slots: [children]
variants:
  - slug: markup
    title: Markup
    props: {{show: true}}
    slots:
      children: |-
        {fragment}
  - slug: text
    title: Text
    props: {{show: false}}
    slots:
      children: |-
        {fragment}
---
<slot></slot>"#
    );
    let catalogue = prepare(&[
        ("panel.component.html", &panel),
        ("label.component.html", LABEL),
    ]);

    let document = compose(&catalogue, "panel/text").unwrap();
    let textarea = walk(&document.tree)
        .find_map(|node| match node {
            Node::Element(element) if element.name == "textarea" => Some(element),
            _ => None,
        })
        .unwrap();
    assert_eq!(
        textarea.children,
        [Node::Text("<ui-label text='$missing'></ui-label>".into())]
    );

    assert_eq!(
        diagnostic(compose(&catalogue, "panel/markup")),
        Some((
            Code::HtmlProps,
            "specs/panel.component.html".into(),
            12,
            64,
            "value path failed: value path is undefined".into(),
        ))
    );
}

#[test]
fn a_read_condition_error_names_the_authored_attribute() {
    let catalogue = prepare(&[(
        "home.screen.html",
        concat!(
            "---\ntitle: Home\n---\n",
            "<textarea>{% if true %}</textarea>{% endif %}\n",
            "<span mokly-if='$missing'>Hidden</span>"
        ),
    )]);
    assert_eq!(
        diagnostic(compose(&catalogue, "home")),
        Some((
            Code::HtmlProps,
            "specs/home.screen.html".into(),
            5,
            7,
            "value path failed: mokly-if value must be boolean".into(),
        ))
    );
}

#[test]
fn a_deferred_error_keeps_its_decoded_path_out_of_the_token() {
    let catalogue = prepare(&[(
        "home.screen.html",
        concat!(
            "---\ntitle: Home\n---\n",
            "{% set details = {} %}\n",
            "<textarea>{% if true %}</textarea>{% endif %}\n",
            "<span mokly-if='$details.key&amp;copy;'>Hidden</span>"
        ),
    )]);
    assert_eq!(
        diagnostic(compose(&catalogue, "home")),
        Some((
            Code::HtmlProps,
            "specs/home.screen.html".into(),
            6,
            7,
            "value path failed: mokly-if value must be boolean".into(),
        ))
    );

    let template = &catalogue.templates["home"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    let (start, token) = body.handles.sites().next().unwrap();
    assert!(!token.contains('&'), "{token}");
    assert_eq!(
        body.handles.authored_path(token, start),
        Some("$details.key&copy;")
    );
}
