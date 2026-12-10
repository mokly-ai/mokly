//! The render graph attaches element maps to saved views and edited prop renders.

use std::fs;
use std::path::Path;

use mokly_model::catalogue::EntryContent;
use mokly_model::data::DataValue;
use mokly_model::element_map::{
    ElementPlace, ElementRegion, ElementRegionKind, ElementSource, LookupBudget, read,
};
use mokly_model::usage::CatalogueUsage;
use tempfile::TempDir;

mod support;

#[test]
fn html_component_link_control_maps_to_its_template_start_tag() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/html-sweep");
    let generation = support::prepare(&root, 8 * 1024 * 1024, 1).0.unwrap();
    let rendered = generation.render("home/index.mobile.html").unwrap();
    let CatalogueUsage::Ready { instances, .. } = &rendered.document.as_ref().unwrap().usage else {
        panic!("ready usage");
    };
    let invocation = instances.iter().find(|record| record.id == "link").unwrap();
    let checked = read(
        rendered.elements.as_deref().unwrap(),
        &mut LookupBudget::new(),
    )
    .unwrap();
    let map = checked.as_map();
    let owner = map
        .regions
        .iter()
        .position(|region| region.1.as_ref() == Some(&invocation.key))
        .unwrap();
    let root = map.rows.iter().find(|row| row.3 == Some(owner)).unwrap();
    assert_eq!(map.strings[root.0], "a");
    let ElementSource(path, line, column) = root.6.as_ref().unwrap();
    assert_eq!(
        (map.strings[*path].as_str(), *line, *column),
        ("specs/parts/leaf.component.html", 12, 1)
    );

    let empty = instances
        .iter()
        .find(|record| record.id == "empty")
        .unwrap();
    let empty_region = map
        .regions
        .iter()
        .find(|region| {
            region.0 == ElementRegionKind::Instance && region.1.as_ref() == Some(&empty.key)
        })
        .expect("empty instance region");
    // Row 0 is <main>. Seven screen children, the panel article, the two
    // ignore-region elements, and the multi component's <strong> precede ui-empty.
    assert_eq!(empty_region.2, Some(ElementPlace(Some(0), 11)));
}

#[test]
fn component_variant_keeps_template_sources_and_leaves_saved_slot_unlocated() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/catalogue");
    let generation = support::prepare(&root, 8 * 1024 * 1024, 1).0.unwrap();
    let rendered = generation
        .render("components/button/disabled/index.mobile.html")
        .unwrap();
    let checked = read(
        rendered.elements.as_deref().unwrap(),
        &mut LookupBudget::new(),
    )
    .unwrap();
    let map = checked.as_map();
    assert_eq!(map.count, 5);
    assert_eq!(map.tag_checksum, 4_275_887_977);
    assert_eq!(
        map.strings,
        [
            "button",
            "specs/components/button.component.html",
            "b",
            "i",
            "em",
            "small"
        ],
    );
    assert_eq!(
        map.regions,
        [ElementRegion(ElementRegionKind::Root, None, None)]
    );
    assert_eq!(map.rows[0].6, Some(ElementSource(1, 26, 1)));
    assert_eq!(
        (map.rows[3].0, map.rows[3].3, &map.rows[3].6),
        (4, Some(0), &None)
    );
    assert_eq!(map.rows[3].7, 198_508_992);
}

#[test]
fn edited_props_get_a_fresh_map_and_pages_and_markdown_have_none() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/catalogue");
    let generation = support::prepare(&root, 8 * 1024 * 1024, 1).0.unwrap();
    let entry = generation
        .catalogue()
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap();
    let EntryContent::Screen { visual, .. } = &entry.content else {
        panic!("home is a screen");
    };
    let route = "home/index.mobile.html";
    let saved = generation.render(route).unwrap();
    let mut edited = visual.props.clone();
    edited.insert("label".into(), DataValue::String("Edited".into()));
    let preview = generation.render_props(route, &edited).unwrap();
    let mut budget = LookupBudget::new();
    let before = read(saved.elements.as_deref().unwrap(), &mut budget).unwrap();
    let after = read(preview.artifact.elements.as_deref().unwrap(), &mut budget).unwrap();
    let (before, after) = (before.as_map(), after.as_map());
    assert_eq!(after.tag_checksum, before.tag_checksum);
    assert_eq!(after.rows[1].0, before.rows[1].0);
    assert_eq!(before.rows[1].7, 574_131_112);
    assert_eq!(after.rows[1].7, 1_532_024_584);
    for route in ["page/index.html", "guide/index.html"] {
        assert_eq!(generation.render(route).unwrap().elements, None, "{route}");
    }
}

#[test]
fn core_maps_match_shared_reader_corpus() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/catalogue");
    let catalogue = support::prepare(&root, 8 * 1024 * 1024, 1).0.unwrap();

    let source = TempDir::new().unwrap();
    let specs = source.path().join("specs");
    fs::create_dir(&specs).unwrap();
    fs::write(source.path().join("mokly.config.json"), "{}").unwrap();
    fs::write(
        specs.join("foreign.screen.html"),
        r#"---
title: Foreign content
---
<main id="sample" class="example">
  <svg viewBox="0 0 1 1"><linearGradient id="shade"></linearGradient></svg>
  <noscript><p>Enable scripts</p></noscript>
  <template><p>A template row</p></template>
  <p>Visible text</p>
</main>
"#,
    )
    .unwrap();
    let foreign = support::prepare(source.path(), 8 * 1024 * 1024, 1)
        .0
        .unwrap();

    let mut changed = Vec::new();
    for (name, generation, route, expected) in [
        (
            "catalogue-home.json.txt",
            &catalogue,
            "home/index.mobile.html",
            include_bytes!(
                "../../../packages/viewer/tests/fixtures/element-maps/core/catalogue-home.json.txt"
            )
            .as_slice(),
        ),
        (
            "catalogue-button-disabled.json.txt",
            &catalogue,
            "components/button/disabled/index.mobile.html",
            include_bytes!(
                "../../../packages/viewer/tests/fixtures/element-maps/core/catalogue-button-disabled.json.txt"
            )
            .as_slice(),
        ),
        (
            "svg-noscript-template.json.txt",
            &foreign,
            "foreign/index.mobile.html",
            include_bytes!(
                "../../../packages/viewer/tests/fixtures/element-maps/core/svg-noscript-template.json.txt"
            )
            .as_slice(),
        ),
    ] {
        let rendered = generation
            .render(route)
            .unwrap_or_else(|error| panic!("{name}: cannot render {route}: {error}"));
        let bytes = rendered
            .elements
            .as_deref()
            .unwrap_or_else(|| panic!("{name}: no element map for {route}"));
        if bytes != expected {
            changed.push(format!(
                "Replace packages/viewer/tests/fixtures/element-maps/core/{name} with these bytes and keep the final newline:\n{}",
                str::from_utf8(bytes).unwrap()
            ));
        }
    }
    assert!(changed.is_empty(), "{}", changed.join("\n"));
}
