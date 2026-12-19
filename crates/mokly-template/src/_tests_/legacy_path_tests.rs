//! Legacy paths with characters that MiniJinja reads as syntax.

use mokly_model::data::DataValue;
use serde_json::{from_value, json};

use crate::engine::Engine;
use crate::error::TemplateError;
use crate::rendered::{HandleValue, RenderedBody};

fn render(source: &str) -> Result<RenderedBody, TemplateError> {
    let schema = from_value(json!({"properties": {
        "details": {"properties": {"größe": {}, "a\"b\\c": {}, "x-": {}}}
    }}))
    .unwrap();
    let props = from_value(json!({"details": {"größe": "Large", "a\"b\\c": "Ready", "x-": "End"}}))
        .unwrap();
    let mut engine = Engine::new();
    engine.compile("body", source, &schema)?;
    engine.render("body", &props)
}

#[test]
fn legacy_prints_preserve_unicode_and_punctuation_in_declared_keys() {
    for (source, expected) in [
        ("{{ details.größe }}", "Large"),
        (r#"{{ details.a"b\c }}"#, "Ready"),
        (
            r#"Keep {{- details.größe -}} {{ details.a"b\c }}: {{details.x-}} next"#,
            "KeepLargeReady: End next",
        ),
        (
            r#"{% raw %}{{ details.a"b\c }}{% endraw %}{# {{ details.größe }} #}{{ details.größe }}"#,
            r#"{{ details.a"b\c }}Large"#,
        ),
        (
            "<p title='{{ details.größe }}'></p>",
            "<p title=\"Large\"></p>",
        ),
    ] {
        let result = render(source)
            .map(|body| body.text)
            .map_err(|error| error.to_string());
        assert_eq!(result, Ok(expected.to_owned()), "{source}");
    }
    let source = "{{ details.größe }}<p>Next</p>";
    let body = render(source).unwrap();
    let later_tag = body.text.find("<p>").unwrap();
    assert_eq!(body.source_offset(later_tag), source.find("<p>"));
}

#[test]
fn quoted_legacy_paths_reach_both_handle_calls() {
    for source in [
        r#"<ui-item text='$details.a"b\c'></ui-item>"#,
        concat!(
            "{% if false %}<textarea>{% else %}",
            r#"<ui-item text='$details.a"b\c'></ui-item>"#,
            "{% endif %}{% if false %}</textarea>{% endif %}"
        ),
    ] {
        let actual = render(source)
            .map(|body| {
                body.handles
                    .sites()
                    .map(
                        |(offset, token)| match body.handles.resolve(token, offset) {
                            Some(HandleValue::Prop(value)) => Some(value.clone()),
                            _ => None,
                        },
                    )
                    .collect::<Vec<_>>()
            })
            .map_err(|error| error.to_string());
        assert_eq!(
            actual,
            Ok(vec![Some(DataValue::String("Ready".into()))]),
            "{source}"
        );
    }
}

#[test]
fn a_printed_ordinary_attribute_keeps_a_quoted_legacy_path_as_text() {
    let result = render(r#"<p {{ 'title' }}='$details.a"b\c'></p>"#)
        .map(|body| body.text)
        .map_err(|error| error.to_string());
    assert_eq!(result, Ok(r#"<p title="$details.a&quot;b\c"></p>"#.into()));
}
