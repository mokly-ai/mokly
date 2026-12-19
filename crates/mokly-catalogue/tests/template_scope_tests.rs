//! Conditional template bindings through catalogue discovery and render.

use serde_json::{from_value, json};

#[path = "support/definitions.rs"]
mod definitions;
#[path = "support/memory.rs"]
mod memory;

#[test]
fn conditional_assignments_keep_render_fallbacks() {
    let name = "specs/home.screen.html";
    let source = concat!(
        "---\ntitle: Home\nprops: {enabled: false, caption: Prop, rows: [1]}\n---\n",
        "{% if enabled %}{% set caption = 'Local' %}{% set note = 'Extra' %}{% endif %}",
        "{% for row in rows %}{% else %}{% set suffix = 'Empty' %}{% endfor %}",
        "<p>{{ caption }}|{{ note | default('Fallback') }}|{{ suffix | default('Rows') }}</p>"
    );
    let prepared = memory::prepare(&json!({"files": {name: source}}));
    assert_eq!(
        prepared
            .as_ref()
            .map(|prepared| prepared.warnings.len())
            .map_err(|error| format!("{error:?}")),
        Ok(0)
    );
    let prepared = prepared.unwrap();
    let engine = prepared.template_engine().unwrap();
    for (enabled, rows, expected) in [
        (true, json!([]), "<p>Local|Extra|Empty</p>"),
        (false, json!([1]), "<p>Prop|Fallback|Rows</p>"),
    ] {
        let props =
            from_value(json!({"enabled": enabled, "caption": "Prop", "rows": rows})).unwrap();
        let actual = engine.render(name, &props).map(|body| body.text);
        assert_eq!(
            actual.map_err(|error| error.to_string()),
            Ok(expected.to_owned())
        );
    }
}
