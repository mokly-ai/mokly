//! Dropped MiniJinja text at the edges of authored attributes.

use mokly_model::data::DataValue;
use serde_json::from_value;
use serde_json::json;

use crate::engine::Engine;
use crate::error::TemplateError;
use crate::rendered::{HandleValue, RenderedBody};

fn render(source: &str) -> Result<RenderedBody, TemplateError> {
    let mut engine = Engine::new();
    let schema =
        from_value(json!({"properties": {"off": {"type": "boolean"}, "label": {}}})).unwrap();
    let props = from_value(json!({"off": false, "label": "Ready"})).unwrap();
    engine.compile("body", source, &schema)?;
    engine.render("body", &props)
}

fn assert_omitted(source: &str) {
    assert_eq!(
        render(source)
            .map(|body| body.text)
            .map_err(|e| e.to_string()),
        Ok("<i ></i>".into())
    );
}

#[test]
fn a_comment_after_the_tag_name_preserves_a_literal_component() {
    let body = render("<ui-item{# note #} title='$label'></ui-item>").unwrap();
    assert_eq!(
        body.handles
            .sites()
            .next()
            .and_then(|(offset, token)| body.handles.resolve(token, offset)),
        Some(&HandleValue::Prop(DataValue::String("Ready".into())))
    );
}

#[test]
fn comments_before_the_value_preserve_whole_value_omission() {
    assert_omitted("<i disabled{# note #}={# second note #} '{{ off }}'></i>");
}

#[test]
fn a_comment_at_the_start_of_a_quoted_value_preserves_omission() {
    assert_omitted("<i disabled='{# note #}{{ off }}'></i>");
}

#[test]
fn a_comment_at_the_end_of_a_quoted_value_preserves_omission() {
    assert_omitted("<i disabled='{{ off }}{# note #}'></i>");
}

#[test]
fn a_comment_after_an_unquoted_value_preserves_a_condition_path() {
    let result = render("<i mokly-if=$off{# note #}></i>");
    assert!(result.is_ok(), "{result:?}");
    let body = result.unwrap();
    let (offset, token) = body.handles.sites().next().unwrap();
    assert_eq!(
        body.handles.resolve(token, offset),
        Some(&HandleValue::Condition(false))
    );
}

#[test]
fn raw_delimiters_and_trimmed_whitespace_do_not_make_a_whole_value_mixed() {
    assert_omitted("<i disabled='{% raw %}{% endraw %}  {{- off -}}  '></i>");
}
