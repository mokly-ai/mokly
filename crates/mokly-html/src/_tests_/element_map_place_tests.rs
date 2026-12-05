//! Places of regions that hold no numbered elements.

use mokly_model::element_map::ElementRegionKind::{Instance, Slot};
use mokly_model::element_map::{ElementMapV1, ElementPlace, ElementRegion, MAX_ELEMENTS};

use crate::tree::{Node, RegionKind, element};

use super::build;
use super::element_map_tests::{composed, region, slot};

#[test]
fn empty_instance_records_its_place_under_body() {
    let map = body_map(vec![instance("empty", vec![])]);
    assert_eq!(
        map.regions,
        [ElementRegion(
            Instance,
            Some("empty".into()),
            Some(ElementPlace(None, 0)),
        )]
    );
}

#[test]
fn text_only_slot_records_its_place_inside_an_element() {
    let map = body_map(vec![element(
        "p",
        &[],
        vec![slot(vec![Node::Text("Label".into())])],
    )]);
    assert_eq!(
        map.regions,
        [ElementRegion(
            Slot,
            Some("shared-key".into()),
            Some(ElementPlace(Some(0), 0)),
        )]
    );
}

#[test]
fn region_with_elements_only_in_a_nested_region_has_no_place() {
    let map = body_map(vec![instance(
        "card",
        vec![slot(vec![element("p", &[], vec![])])],
    )]);
    assert_eq!(
        map.regions,
        [
            ElementRegion(Instance, Some("card".into()), None),
            ElementRegion(Slot, Some("shared-key".into()), None),
        ]
    );
    assert_eq!(map.rows[0].3, Some(1));
}

#[test]
fn nested_empty_regions_record_places_in_region_order() {
    let map = body_map(vec![instance("card", vec![slot(vec![])])]);
    assert_eq!(
        map.regions,
        [
            ElementRegion(Instance, Some("card".into()), Some(ElementPlace(None, 0))),
            ElementRegion(Slot, Some("shared-key".into()), Some(ElementPlace(None, 0))),
        ]
    );
}

#[test]
fn region_in_noscript_content_uses_noscript_as_parent() {
    let map = body_map(vec![element(
        "noscript",
        &[],
        vec![element(
            "div",
            &[],
            vec![instance("fallback", vec![element("p", &[], vec![])])],
        )],
    )]);
    assert_eq!(map.count, 1);
    assert_eq!(
        map.regions,
        [ElementRegion(
            Instance,
            Some("fallback".into()),
            Some(ElementPlace(Some(0), 0)),
        )]
    );
}

#[test]
fn region_in_template_content_uses_the_template_place() {
    let map = body_map(vec![
        element("h1", &[], vec![]),
        element(
            "template",
            &[],
            vec![element(
                "div",
                &[],
                vec![instance("inert", vec![element("p", &[], vec![])])],
            )],
        ),
        element("p", &[], vec![]),
    ]);
    assert_eq!(map.count, 2);
    assert_eq!(
        map.regions,
        [ElementRegion(
            Instance,
            Some("inert".into()),
            Some(ElementPlace(None, 1)),
        )]
    );
}

#[test]
fn empty_region_counts_only_preceding_numbered_children_of_its_parent() {
    let map = body_map(vec![element(
        "main",
        &[],
        vec![
            element("p", &[], vec![element("em", &[], vec![])]),
            instance("empty", vec![]),
            element("p", &[], vec![]),
        ],
    )]);
    assert_eq!(
        map.regions,
        [ElementRegion(
            Instance,
            Some("empty".into()),
            Some(ElementPlace(Some(0), 1)),
        )]
    );
}

fn body_map(children: Vec<Node>) -> ElementMapV1 {
    let document = composed(vec![element(
        "html",
        &[],
        vec![element("body", &[], children)],
    )]);
    build(&document, MAX_ELEMENTS).unwrap()
}

fn instance(key: &str, children: Vec<Node>) -> Node {
    region(
        RegionKind::Instance {
            path: "card".into(),
            key: key.into(),
            local_id: key.into(),
            props_key: String::new(),
        },
        children,
    )
}
