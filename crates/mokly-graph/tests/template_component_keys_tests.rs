//! Document planning follows component calls in template markup.

use std::fs;
use std::path::Path;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::routes;
use tempfile::TempDir;

mod support;

fn fixture() -> TempDir {
    let root = TempDir::new().unwrap();
    fs::create_dir(root.path().join("specs")).unwrap();
    fs::write(root.path().join("mokly.config.json"), "{}").unwrap();
    root
}

fn component(root: &Path, name: &str, body: &str) {
    fs::write(
        root.join(format!("specs/{name}.component.html")),
        format!(
            "---\ntitle: {name}\nelement: ui-{name}\npropSchema: {{type: object, additionalProperties: false}}\n---\n{body}"
        ),
    )
    .unwrap();
}

fn screen(root: &Path, body: &str) {
    fs::write(
        root.join("specs/home.screen.html"),
        format!("---\ntitle: Home\n---\n{body}"),
    )
    .unwrap();
}

fn route(path: &str) -> String {
    routes::view(path, Viewport::Mobile, ColorScheme::Light)
}

fn assert_renders_without_false_cycle(body: &str) {
    let root = fixture();
    component(root.path(), "a", "<ui-b></ui-b>");
    component(root.path(), "b", &format!("{body}<h1>Child</h1>"));
    screen(root.path(), "<ui-a></ui-a>");

    let (generation, _) = support::prepare(root.path(), 0, 1);
    let rendered = generation
        .and_then(|generation| generation.render(&route("home")))
        .map(|artifact| String::from_utf8_lossy(&artifact.bytes).contains("<h1>Child</h1>"))
        .map_err(|error| error.to_string());
    assert_eq!(rendered, Ok(true));
}

#[test]
fn a_template_comment_cannot_close_a_component_cycle() {
    assert_renders_without_false_cycle("{# <ui-a></ui-a> #}");
}

#[test]
fn a_template_string_cannot_close_a_component_cycle() {
    assert_renders_without_false_cycle(r#"{{ "<ui-a></ui-a>" }}"#);
}

fn assert_tracks_call_after_comment(root: &Path, path: &str) {
    component(root, "a", "<h1>Before</h1>");
    component(root, "b", "<p>Unused</p>");
    let route = route(path);
    let before = support::prepare(root, 0, 1).0.unwrap();
    component(root, "a", "<h1>After</h1>");
    let after = support::prepare(root, 0, 1).0.unwrap();

    assert_ne!(before.plans()[&route].key, after.plans()[&route].key);
}

#[test]
fn an_entry_key_tracks_a_call_after_a_comment_with_an_open_tag() {
    let root = fixture();
    screen(root.path(), "{# <ui-b #}<ui-a></ui-a>");
    assert_tracks_call_after_comment(root.path(), "home");
}

#[test]
fn a_saved_slot_key_tracks_a_call_after_a_comment_with_an_open_tag() {
    let root = fixture();
    fs::write(
        root.path().join("specs/panel.component.html"),
        r#"---
title: Panel
element: ui-panel
propSchema: {type: object, additionalProperties: false}
slots: [children]
variants:
  - slug: filled
    title: Filled
    props: {}
    slots:
      children: "{# <ui-b #}<ui-a></ui-a>"
---
<slot></slot>"#,
    )
    .unwrap();
    assert_tracks_call_after_comment(root.path(), "panel/filled");
}
