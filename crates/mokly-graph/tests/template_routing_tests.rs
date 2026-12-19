//! Route keys for nested template bodies and saved slots.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_graph::cache::RenderCache;
use mokly_graph::types::RenderGeneration;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::routes;
use tempfile::TempDir;

mod support;

fn write(root: &Path, path: &str, source: &str) {
    let file = root.join(path);
    fs::create_dir_all(file.parent().unwrap()).unwrap();
    fs::write(file, source).unwrap();
}

fn prepare(root: &Path, cache: &Arc<dyn RenderCache>) -> Arc<dyn RenderGeneration> {
    support::prepare_with_cache(root, cache.clone(), 1, Default::default())
        .0
        .unwrap()
}

#[test]
fn nested_template_links_key_only_the_destination_selected_by_call_props() {
    let root = TempDir::new().unwrap();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"colorSchemes":["light","dark"]}"#,
    );
    write(
        root.path(),
        "specs/a.screen.html",
        "---\ntitle: A\nprops: {primary: true}\n---\n<ui-pass primary=\"$primary\"></ui-pass>",
    );
    let choice = concat!(
        "---\ntitle: Choice\nelement: ELEMENT\nprops: {primary: false}\n",
        "propSchema: {type: object, additionalProperties: false, properties: {primary: {type: boolean}}}\n---\n",
    );
    write(
        root.path(),
        "specs/pass.component.html",
        &format!(
            "{}<ui-go primary=\"$primary\"></ui-go>",
            choice.replace("ELEMENT", "ui-pass")
        ),
    );
    write(
        root.path(),
        "specs/go.component.html",
        &format!(
            "{}<a href=\"mock:{{% if primary %}}b{{% else %}}c{{% endif %}}\">Go</a>",
            choice.replace("ELEMENT", "ui-go")
        ),
    );
    let dark_target = "---\ntitle: Target\n---\n<h1>Target</h1>";
    let light_target = "---\ntitle: Target\ncolorSchemes: [light]\n---\n<h1>Target</h1>";
    write(root.path(), "specs/b.screen.html", dark_target);
    write(root.path(), "specs/c.screen.html", dark_target);

    let route = routes::view("a", Viewport::Mobile, ColorScheme::Dark);
    let (first, cache) = support::prepare(root.path(), 8 * 1024 * 1024, 1);
    let first = first.unwrap();
    let before = first.render(&route).unwrap();
    assert!(String::from_utf8_lossy(&before.bytes).contains("../b/index.mobile.dark.html"));

    write(root.path(), "specs/c.screen.html", light_target);
    let second = prepare(root.path(), &cache);
    assert_eq!(first.plans()[&route].key, second.plans()[&route].key);

    write(root.path(), "specs/b.screen.html", light_target);
    let third = prepare(root.path(), &cache);
    assert_ne!(first.plans()[&route].key, third.plans()[&route].key);
    let after = third.render(&route).unwrap();
    assert!(String::from_utf8_lossy(&after.bytes).contains("../b/index.mobile.html"));
}

#[test]
fn a_saved_slot_can_route_a_call_to_its_own_component_with_other_props() {
    let root = TempDir::new().unwrap();
    write(
        root.path(),
        "mokly.config.json",
        r#"{"colorSchemes":["light","dark"]}"#,
    );
    write(
        root.path(),
        "specs/b.screen.html",
        "---\ntitle: B\n---\n<p>B</p>",
    );
    write(
        root.path(),
        "specs/c.screen.html",
        "---\ntitle: C\n---\n<p>C</p>",
    );
    write(
        root.path(),
        "specs/link.component.html",
        r#"---
title: Link
element: ui-link
propSchema: {type: object, additionalProperties: false, properties: {primary: {type: boolean}}}
props: {primary: false}
slots: [children]
variants:
  - slug: saved
    title: Saved
    props: {}
    slots:
      children: '<ui-link primary="true"></ui-link>'
---
<a href="mock:{% if primary %}b{% else %}c{% endif %}">Go</a><slot></slot>"#,
    );

    let route = routes::view("link/saved", Viewport::Mobile, ColorScheme::Dark);
    let (first, cache) = support::prepare(root.path(), 8 * 1024 * 1024, 1);
    let first = first.unwrap();
    let before = first.render(&route).unwrap();
    assert!(String::from_utf8_lossy(&before.bytes).contains("../../b/index.mobile.dark.html"));
    write(
        root.path(),
        "specs/b.screen.html",
        "---\ntitle: B\ncolorSchemes: [light]\n---\n<p>B</p>",
    );
    let second = prepare(root.path(), &cache);
    assert_ne!(first.plans()[&route].key, second.plans()[&route].key);
    let after = second.render(&route).unwrap();
    assert!(String::from_utf8_lossy(&after.bytes).contains("../../b/index.mobile.html"));
}
