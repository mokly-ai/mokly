//! The render graph attaches element maps to saved views and edited prop renders.

use std::path::Path;

use mokly_model::catalogue::EntryContent;
use mokly_model::data::DataValue;
use mokly_model::element_map::{ElementMapV1, ElementRegion, ElementRegionKind, ElementSource};
use mokly_model::usage::CatalogueUsage;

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
    let map: ElementMapV1 = serde_json::from_slice(rendered.elements.as_deref().unwrap()).unwrap();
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
}

#[test]
fn component_variant_keeps_template_sources_and_leaves_saved_slot_unlocated() {
    let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/catalogue");
    let generation = support::prepare(&root, 8 * 1024 * 1024, 1).0.unwrap();
    let rendered = generation
        .render("components/button/disabled/index.mobile.html")
        .unwrap();
    let map: ElementMapV1 = serde_json::from_slice(rendered.elements.as_deref().unwrap()).unwrap();
    assert_eq!(map.count, 5);
    assert_eq!(map.tag_checksum, 5_456_995);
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
        [ElementRegion(ElementRegionKind::Root, None, 0)]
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
    let before: ElementMapV1 = serde_json::from_slice(saved.elements.as_deref().unwrap()).unwrap();
    let after: ElementMapV1 =
        serde_json::from_slice(preview.artifact.elements.as_deref().unwrap()).unwrap();
    assert_eq!(after.tag_checksum, before.tag_checksum);
    assert_eq!(after.rows[1].0, before.rows[1].0);
    assert_eq!(before.rows[1].7, 574_131_112);
    assert_eq!(after.rows[1].7, 1_532_024_584);
    for route in ["page/index.html", "guide/index.html"] {
        assert_eq!(generation.render(route).unwrap().elements, None, "{route}");
    }
}
