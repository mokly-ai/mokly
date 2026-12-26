//! HTML token and text mode behavior across catalogue rendering and composition.

use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::data::Props;
use mokly_model::prop_schema::PropSchema;

use crate::serialize;
use crate::template_composition_tests::{compose, prepare};

fn render(catalogue: &PreparedCatalogue, path: &str) -> String {
    catalogue
        .render_template(
            &catalogue.templates[path],
            &PropSchema::default(),
            &Props::default(),
        )
        .unwrap_or_else(|error| panic!("The template renders: {error:?}"))
        .text
}

fn composed(catalogue: &PreparedCatalogue, path: &str) -> String {
    let result = compose(catalogue, path).map(|document| serialize::html(&document.tree));
    assert!(result.is_ok(), "Composition succeeds: {result:?}");
    result.unwrap()
}

#[test]
fn comments_inside_value_paths_keep_the_path() {
    let catalogue = prepare(&[(
        "home.screen.html",
        concat!(
            "---\ntitle: Home\nprops: {show: true}\n---\n",
            "<p mokly-if=\"$sh{# note #}ow\">Ready</p>",
            "<b mokly-{# note #}if=$sh{# note #}ow>Ready too</b>"
        ),
    )]);
    let html = composed(&catalogue, "home");
    assert!(html.contains("<p>Ready</p><b>Ready too</b>"), "{html}");
}

fn saved_slot(source: &str) -> PreparedCatalogue {
    let input = format!(
        "---\ntitle: Note\nelement: ui-note\nprops: {{label: Ready}}\n\
         propSchema: {{type: object, additionalProperties: false, properties: {{label: {{type: string}}}}}}\n\
         slots: [children]\n\
         variants:\n  - slug: saved\n    title: Saved\n    props: {{}}\n    slots:\n      children: {}\n\
         ---\n<slot></slot>",
        serde_json::json!(source)
    );
    prepare(&[("note.component.html", &input)])
}

#[test]
fn a_comment_in_a_saved_slot_tag_name_keeps_the_literal_name() {
    let catalogue = saved_slot("<scr{# note #}ipt></script>");
    let html = composed(&catalogue, "note/saved");
    assert!(html.contains("<script></script>"), "{html}");
}

#[test]
fn an_unregistered_saved_slot_tag_keeps_declared_paths_as_text() {
    let catalogue = saved_slot(r#"<unknown-widget label="$label"></unknown-widget>"#);
    let html = composed(&catalogue, "note/saved");
    assert!(
        html.contains(r#"<unknown-widget label="$label"></unknown-widget>"#),
        "{html}"
    );
}

#[test]
fn an_unregistered_saved_slot_tag_keeps_undeclared_paths_as_text() {
    let catalogue = saved_slot(r#"<unknown-widget label="$foo"></unknown-widget>"#);
    let html = composed(&catalogue, "note/saved");
    assert!(
        html.contains(r#"<unknown-widget label="$foo"></unknown-widget>"#),
        "{html}"
    );
}

#[test]
fn a_printed_condition_name_controls_an_ordinary_element() {
    let catalogue = prepare(&[(
        "home.screen.html",
        concat!(
            "---\ntitle: Home\nprops: {show: true}\n",
            "variants: [{slug: hidden, title: Hidden, props: {show: false}}]\n---\n",
            "<main><p {{ 'mokly-if' }}=\"$show\">Ready</p></main>"
        ),
    )]);
    for (path, expected) in [
        ("home", "<main><p>Ready</p></main>"),
        ("home/hidden", "<main></main>"),
    ] {
        let html = composed(&catalogue, path);
        assert!(html.contains(expected), "{path}: {html}");
    }
}

#[test]
fn a_plain_value_keeps_cr_in_whole_and_mixed_component_attributes() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            concat!(
                "---\ntitle: Home\nprops: {label: \"a\\r\\nb\\rc\"}\n---\n",
                "<ui-label whole=\"{{ label }}\" mixed=\"prefix {{ label }} suffix\"></ui-label>"
            ),
        ),
        (
            "label.component.html",
            concat!(
                "---\ntitle: Label\nelement: ui-label\npropSchema:\n  type: object\n",
                "  additionalProperties: false\n  properties:\n",
                "    whole: {enum: [\"a\\r\\nb\\rc\"]}\n",
                "    mixed: {enum: [\"prefix a\\r\\nb\\rc suffix\"]}\n",
                "---\n<p>{{ whole }}{{ mixed }}</p>"
            ),
        ),
    ]);
    assert!(composed(&catalogue, "home").contains("prefix a\nb\nc suffix"));
}

#[test]
fn a_macro_keeps_html_line_endings_in_a_component_attribute() {
    let catalogue = prepare(&[
        (
            "home.screen.html",
            "---\ntitle: Home\n---\n{% macro word() %}a\r\nb{% endmacro %}<ui-label text=\"{{ word() }}\"></ui-label>",
        ),
        (
            "label.component.html",
            concat!(
                "---\ntitle: Label\nelement: ui-label\npropSchema:\n  type: object\n",
                "  additionalProperties: false\n  properties:\n",
                "    text: {enum: [\"a\\nb\"]}\n---\n<p>{{ text }}</p>"
            ),
        ),
    ]);
    assert!(composed(&catalogue, "home").contains("<p>a\nb</p>"));
}

#[test]
fn raw_text_escaping_uses_the_rendered_tag_and_its_prints() {
    for (body, expected) in [
        (
            "<{{ 'style' }}>p { background: url({{ src }}); }</{{ 'style' }}>",
            "<style>p { background: url(/img/O'Connor.png); }</style>",
        ),
        (
            "<{% if css %}style{% else %}div{% endif %}>{{ src }}</{% if css %}style{% else %}div{% endif %}>",
            "<style>/img/O'Connor.png</style>",
        ),
        (
            "<noframes>{{ src }}</noframes>",
            "<noframes>/img/O'Connor.png</noframes>",
        ),
        (
            "{% macro sheet(tag) %}<{{ tag }}>{{ src }}</{{ tag }}>{% endmacro %}{{ sheet('style') }}",
            "<style>/img/O'Connor.png</style>",
        ),
    ] {
        let input = format!(
            "---\ntitle: Home\n---\n{{% set src = \"/img/O'Connor.png\" %}}{{% set css = true %}}{body}"
        );
        let catalogue = prepare(&[("home.screen.html", &input)]);
        assert_eq!(render(&catalogue, "home").trim(), expected, "{body}");
    }
}

const LABEL: &str = concat!(
    "---\ntitle: Label\nelement: ui-label\npropSchema:\n  type: object\n",
    "  additionalProperties: false\n  properties: {text: {type: string}}\n",
    "---\n<b>{{ text }}</b>"
);

fn with_label(body: &str) -> PreparedCatalogue {
    let input = format!("---\ntitle: Home\n---\n{body}");
    prepare(&[
        ("home.screen.html", &input),
        ("label.component.html", LABEL),
    ])
}

#[test]
fn alternate_textarea_arms_keep_markup_and_value_paths_when_visible() {
    for (open, expected) in [
        ("true", "<textarea>Raw</textarea>"),
        ("false", "<b>Ready</b>"),
    ] {
        let catalogue = with_label(&format!(
            concat!(
                "{{% set label = 'Ready' %}}{{% if {} %}}<textarea>Raw{{% else %}}",
                "<ui-label text=\"$label\"></ui-label>{{% endif %}}",
                "{{% if {} %}}</textarea>{{% endif %}}"
            ),
            open, open,
        ));
        let html = composed(&catalogue, "home");
        assert!(html.contains(expected), "{open}: {html}");
    }
}

#[test]
fn a_textarea_keeps_authored_attribute_text_and_does_not_read_the_path() {
    let catalogue = with_label(concat!(
        "{% set close = false %}<textarea>{% if close %}</textarea>",
        "{% else %}<ui-label text='$label'></ui-label></textarea>{% endif %}"
    ));
    assert_eq!(
        render(&catalogue, "home").trim(),
        "<textarea><ui-label text='$label'></ui-label></textarea>"
    );
}

#[test]
fn an_html_comment_keeps_authored_attribute_text() {
    for (open, expected, label_visible) in [
        ("true", "<!--<ui-label text='$label'></ui-label>-->", false),
        ("false", "<p>Outside</p>", true),
    ] {
        let catalogue = with_label(&format!(
            concat!(
                "{{% set label = 'Ready' %}}{{% set open = {} %}}",
                "{{% if open %}}<!--{{% else %}}<p>Outside</p>{{% endif %}}",
                "<ui-label text='$label'></ui-label>{{% if open %}}-->{{% endif %}}"
            ),
            open
        ));
        let html = composed(&catalogue, "home");
        let body = render(&catalogue, "home");
        assert!(body.trim().starts_with(expected), "{open}: {body}");
        assert_eq!(
            html.contains("<b>Ready</b>"),
            label_visible,
            "{open}: {html}"
        );
    }
}

#[test]
fn a_textarea_else_arm_can_omit_a_whole_boolean_attribute() {
    let catalogue = with_label(concat!(
        "{% set show_text = false %}{% set blocked = false %}",
        "{% if show_text %}<textarea>{% else %}<button disabled=\"{{ blocked }}\">Go</button>{% endif %}",
        "{% if show_text %}</textarea>{% endif %}"
    ));
    let html = composed(&catalogue, "home");
    assert!(html.contains("<button>Go</button>"), "{html}");
}

#[test]
fn a_macro_called_after_an_unused_style_arm_keeps_its_html() {
    let catalogue = with_label(concat!(
        "{% macro link() %}<b>Ready</b>{% endmacro %}",
        "{% set css = false %}{% if css %}<style>{% else %}{{ link() }}{% endif %}",
        "{% if css %}</style>{% endif %}"
    ));
    let html = composed(&catalogue, "home");
    assert!(html.contains("<b>Ready</b>"), "{html}");
}

#[test]
fn mixed_unquoted_values_quote_only_in_markup() {
    for (open, expected) in [
        ("true", "<textarea><p title=Task-A B></p></textarea>"),
        ("false", "<p title=\"Task-A B\"></p>"),
    ] {
        let catalogue = with_label(&format!(
            concat!(
                "{{% set open = {} %}}{{% if open %}}<textarea>{{% endif %}}",
                "<p title=Task-{{{{ 'A B' }}}}></p>{{% if open %}}</textarea>{{% endif %}}"
            ),
            open
        ));
        assert_eq!(render(&catalogue, "home").trim(), expected, "{open}");
    }
}

#[test]
fn raw_prints_keep_the_locations_of_following_value_handles() {
    let catalogue = with_label(concat!(
        "{% set label = 'Ready' %}",
        "<{{ 'style' }}>p{background:url({{ '/a/b' }})}</{{ 'style' }}>",
        "<ui-label text='$label'></ui-label>"
    ));
    let template = &catalogue.templates["home"];
    let body = catalogue
        .render_template(template, &PropSchema::default(), &Props::default())
        .unwrap();
    assert!(body.text.contains("<style>p{background:url(/a/b)}</style>"));
    let tag = body.text.find("<ui-label").unwrap();
    assert_eq!(body.source_offset(tag), template.body.find("<ui-label"));
    let (_, token) = body.handles.sites().next().unwrap();
    let start = body.text.find(token).unwrap();
    assert_eq!(body.handles.authored_path(token, start), Some("$label"));
}
