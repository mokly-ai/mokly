//! Already escaped values keep their references when printed in attributes.

use mokly_model::prop_schema::PropSchema;
use serde_json::{from_value, json};

use crate::engine::Engine;

const SAFE_VALUES: &str = concat!(
    "{% macro quoted(value) %}\"{{ value }}{% endmacro %}",
    "{% set captured %}'{{ label }}{% endset %}"
);

fn render(body: &str) -> String {
    let mut engine = Engine::new();
    let source = format!("{SAFE_VALUES}{body}");
    engine
        .compile("body", &source, &PropSchema::default())
        .unwrap();
    let props = from_value(json!({"label": "A & B's / note"})).unwrap();
    engine.render("body", &props).unwrap().text
}

#[test]
fn safe_strings_keep_their_references_in_whole_attributes() {
    let body = r#"<p title='{{ label | escape }}' aria-label="{{ quoted(label) }}" data-note='{{ captured }}'></p>"#;
    assert_eq!(
        render(body),
        concat!(
            "<p title=\"A &amp; B&#x27;s &#x2f; note\" ",
            "aria-label=\"&quot;A &amp; B&#x27;s &#x2f; note\" ",
            "data-note=\"&#x27;A &amp; B&#x27;s &#x2f; note\"></p>"
        )
    );
}

#[test]
fn safe_strings_keep_their_references_and_quotes_stay_inside_mixed_attributes() {
    let body = r#"<p title='Note: {{ label | escape }}' aria-label="Note: {{ quoted(label) }}" data-note=Note-{{ captured }}></p>"#;
    assert_eq!(
        render(body),
        concat!(
            "<p title='Note: A &amp; B&#x27;s &#x2f; note' ",
            "aria-label=\"Note: &quot;A &amp; B&#x27;s &#x2f; note\" ",
            "data-note=\"Note-&#x27;A &amp; B&#x27;s &#x2f; note\"></p>"
        )
    );
}
