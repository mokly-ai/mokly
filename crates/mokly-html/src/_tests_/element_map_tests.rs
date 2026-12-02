//! Numbering and hashing on the final body tree and its ownership ranges.

use std::sync::Arc;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::element_map::{
    ElementMapV1, ElementRegion, ElementRegionKind, ElementRow, ElementSource, MAX_ELEMENTS,
};
use mokly_model::usage::{CatalogueUsage, ComponentInputOwner};
use unimock::{MockFn, Unimock, matching};

use crate::composition::{ComposeRequest, Composed, Composer, HtmlComposer};
use crate::fragment::{Fragment, FragmentRendererMock};
use crate::tree::{Node, Region, RegionKind, element};
use crate::{controls, links, normalization, parse, regions, support};

use super::build;

const EMPTY_TEXT: u32 = 2_166_136_261;

#[test]
fn body_numbers_preserve_foreign_names_and_skip_only_html_inert_content() {
    let document = composed(parse::html(DeliveredHtml::document(concat!(
        "<head><title>Head</title><template><b>Head content</b></template></head>",
        "<body id='body'><DIV id='same' class='same'><template>hidden<b>inert</b></template>",
        "<noscript>hidden<b>inert</b></noscript>",
        "<svg><linearGradient/><template><g>foreign template</g></template>",
        "<noscript><g>foreign noscript</g></noscript></svg>",
        "<math><mi>π</mi></math></DIV><div id=''>tail</div></body>",
    ))));
    let map = build(&document, MAX_ELEMENTS).unwrap();
    assert_eq!(map.count, 12);
    assert_eq!(map.tag_checksum, 118_410_882);
    assert_eq!(
        map.strings,
        [
            "div",
            "same",
            "template",
            "noscript",
            "svg",
            "linearGradient",
            "g",
            "math",
            "mi",
            ""
        ]
    );
    assert_eq!(
        map.rows,
        [
            ElementRow(0, 0, None, None, Some(1), Some(1), None, EMPTY_TEXT),
            ElementRow(2, 0, Some(0), None, None, None, None, EMPTY_TEXT),
            ElementRow(3, 0, Some(0), None, None, None, None, EMPTY_TEXT),
            ElementRow(4, 1, Some(0), None, None, None, None, EMPTY_TEXT),
            ElementRow(5, 1, Some(3), None, None, None, None, EMPTY_TEXT),
            ElementRow(2, 1, Some(3), None, None, None, None, EMPTY_TEXT),
            ElementRow(6, 1, Some(5), None, None, None, None, 1_438_568_559),
            ElementRow(3, 1, Some(3), None, None, None, None, EMPTY_TEXT),
            ElementRow(6, 1, Some(7), None, None, None, None, 3_305_273_357),
            ElementRow(7, 2, Some(0), None, None, None, None, EMPTY_TEXT),
            ElementRow(8, 2, Some(9), None, None, None, None, 3_450_233_754),
            ElementRow(0, 0, None, None, Some(9), None, None, 255_436_899),
        ]
    );
}

#[test]
fn regions_keep_dom_parent_and_own_text_while_the_nearest_range_owns_each_row() {
    let main = element(
        "main",
        &[],
        vec![
            text(" \t"),
            ignore(
                "inner",
                vec![text("A \t"), element("i", &[], vec![text("x")])],
            ),
            text("\nB"),
            Node::Comment("kept outside the digest".into()),
            region(
                RegionKind::Instance {
                    path: "card".into(),
                    key: "shared-key".into(),
                    local_id: "card".into(),
                    props_key: String::new(),
                },
                vec![
                    element("em", &[], vec![]),
                    slot(vec![element("b", &[], vec![text("é")]), text("C")]),
                    slot(vec![element("b", &[], vec![])]),
                ],
            ),
            text("\u{a0} D  "),
        ],
    );
    let root = region(
        RegionKind::Root {
            path: "panel".into(),
        },
        vec![main],
    );
    let outside = ignore("outside", vec![element("p", &[], vec![])]);
    let document = composed(vec![element(
        "html",
        &[],
        vec![element("body", &[], vec![root, outside])],
    )]);
    let map = build(&document, MAX_ELEMENTS).unwrap();
    assert_eq!(
        map.regions,
        [
            ElementRegion(ElementRegionKind::Root, None, 0),
            ElementRegion(ElementRegionKind::Instance, Some("shared-key".into()), 0),
            ElementRegion(ElementRegionKind::Slot, Some("shared-key".into()), 0),
            ElementRegion(ElementRegionKind::Slot, Some("shared-key".into()), 1),
        ]
    );
    assert_eq!(
        map.rows,
        [
            ElementRow(0, 0, None, Some(0), None, None, None, 1_729_372_349),
            ElementRow(1, 0, Some(0), Some(0), None, None, None, 4_245_442_695),
            ElementRow(2, 0, Some(0), Some(1), None, None, None, EMPTY_TEXT),
            ElementRow(3, 0, Some(0), Some(2), None, None, None, 513_665_217),
            ElementRow(3, 0, Some(0), Some(3), None, None, None, EMPTY_TEXT),
            ElementRow(4, 0, None, None, None, None, None, EMPTY_TEXT),
        ]
    );
}

#[test]
fn callback_link_control_has_no_source_but_authored_html_keeps_its_start_tag() {
    let catalogue = support::prepared(
        "<main id='start' class='panel'><ui-js label='React' to='home'></ui-js></main>",
    );
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap();
    let renderer = Unimock::new(
        FragmentRendererMock::render
            .some_call(matching!(_))
            .returns(Ok(Fragment {
                html: "<span id='start' class='panel'>React</span>".into(),
                ..Default::default()
            })),
    );
    let composer = HtmlComposer {
        fragments: Arc::new(renderer),
    };
    let mut document = composer
        .compose(&ComposeRequest {
            catalogue: &catalogue,
            entry,
            viewport: Viewport::Mobile,
            color_scheme: ColorScheme::Light,
            stylesheets: Vec::new(),
        })
        .unwrap();
    let route = "home/index.mobile.html";
    controls::adapt(&mut document.tree, route).unwrap();
    links::rewrite(
        &mut document.tree,
        &catalogue.model.entries,
        entry,
        route,
        Viewport::Mobile,
        ColorScheme::Light,
    )
    .unwrap();
    normalization::composed(&mut document, entry, &catalogue).unwrap();
    let map = build(&document, MAX_ELEMENTS).unwrap();
    assert_eq!(
        map.strings,
        ["main", "start", "panel", "specs/home.screen.html", "a"]
    );
    assert_eq!(
        map.rows.iter().map(|row| row.6.clone()).collect::<Vec<_>>(),
        [Some(ElementSource(3, 5, 1)), None],
    );
}

#[test]
fn the_builder_returns_the_complete_map_at_the_element_limit_and_none_above_it() {
    let at_limit = composed(parse::html(DeliveredHtml::document("<main><i></i></main>")));
    let above_limit = composed(parse::html(DeliveredHtml::document(
        "<main><i></i><b></b></main>",
    )));
    assert_eq!(
        build(&at_limit, 2),
        Some(ElementMapV1 {
            schema_version: 1,
            count: 2,
            tag_checksum: 1_082_810_073,
            strings: vec!["main".into(), "i".into()],
            regions: vec![],
            rows: vec![
                ElementRow(0, 0, None, None, None, None, None, EMPTY_TEXT),
                ElementRow(1, 0, Some(0), None, None, None, None, EMPTY_TEXT),
            ],
        })
    );
    assert_eq!(build(&above_limit, 2), None);
}

#[test]
fn ready_empty_body_has_an_empty_map_and_pending_usage_has_none() {
    let mut document = composed(parse::html(DeliveredHtml::document(
        "<title>Only head</title>",
    )));
    let map = build(&document, MAX_ELEMENTS).unwrap();
    assert_eq!((map.count, map.tag_checksum), (0, EMPTY_TEXT));
    assert!(map.rows.is_empty());
    document.usage = CatalogueUsage::Pending;
    assert_eq!(build(&document, MAX_ELEMENTS), None);
}

fn composed(mut tree: Vec<Node>) -> Composed {
    let ranges = regions::number(&mut tree);
    Composed {
        tree,
        usage: CatalogueUsage::Ready {
            instances: Vec::new(),
            slots: Vec::new(),
            ranges,
        },
        warnings: Vec::new(),
        resources: Vec::new(),
        components: Vec::new(),
        links: Vec::new(),
    }
}

fn text(value: &str) -> Node {
    Node::Text(value.into())
}

fn region(kind: RegionKind, children: Vec<Node>) -> Node {
    Node::Region {
        region: Region {
            id: String::new(),
            kind,
        },
        children,
    }
}

fn ignore(id: &str, children: Vec<Node>) -> Node {
    region(
        RegionKind::Ignore {
            id: id.into(),
            material_key: None,
        },
        children,
    )
}

fn slot(children: Vec<Node>) -> Node {
    region(
        RegionKind::Slot {
            key: "shared-key".into(),
            instance_key: "shared-key".into(),
            name: "children".into(),
            owner: ComponentInputOwner::Entry,
        },
        children,
    )
}
