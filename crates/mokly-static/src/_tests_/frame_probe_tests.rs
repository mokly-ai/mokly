//! Published metadata stays inert, bounded, and inside even an implicit head.

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_html::composition::Composed;
use mokly_html::parse;
use mokly_html::tree::{self, Node};
use mokly_model::usage::{CatalogueUsage, ComponentRangeRecord, ComponentRangeTarget};

use crate::error::Error;
use crate::frame_probe::{check, inject};
use crate::frame_probe_error::FrameProbeFailure;

pub(super) fn document(html: &str) -> Composed {
    Composed {
        tree: parse::html(DeliveredHtml::document(html)),
        usage: CatalogueUsage::Ready {
            instances: vec![],
            slots: vec![],
            ranges: vec![],
        },
        warnings: vec![],
        resources: vec![],
        components: vec![],
        links: vec![],
        repository_loads: Default::default(),
    }
}
#[test]
fn publication_uses_the_head_and_does_not_change_body_child_positions() {
    let html = String::from_utf8(
        inject(
            &document("<main><h1>Title</h1><p>Body</p></main>"),
            "home/index.html",
        )
        .unwrap(),
    )
    .unwrap();
    assert!(html.find("data-mokly-frame-probe").unwrap() < html.find("</head>").unwrap());
    assert!(html.ends_with("<body><main><h1>Title</h1><p>Body</p></main></body></html>"));
    insta::assert_snapshot!(html);
}
#[test]
fn the_script_precedes_an_authored_base_and_policy_and_the_map_ends_the_head() {
    for head in [
        "<base href=\"https://cdn.example/\"><title>Page</title>",
        "<meta http-equiv=\"Content-Security-Policy\" content=\"script-src 'none'\">",
        "<script>document.head.append(document.createElement('base'))</script>",
        "<!-- comment --><meta charset=\"utf-8\">",
    ] {
        let page =
            format!("<!doctype html><!-- licence --><html><head>{head}</head><body></body></html>");
        let html = String::from_utf8(inject(&document(&page), "home/index.html").unwrap()).unwrap();
        assert_eq!(
            html,
            format!(
                "<!doctype html><!-- licence --><html><head>\
                 <script src=\"/mokly-viewer/client/frame-probe.js\"></script>{head}\
                 <template data-mokly-frame-probe=\"\">\
                 {{&quot;ranges&quot;:[],&quot;links&quot;:[]}}</template></head><body></body></html>"
            )
        );
    }
}
#[test]
fn oversized_usage_is_explicit_and_never_truncated() {
    let mut document = document("<p>Body</p>");
    document.usage = CatalogueUsage::Ready {
        instances: vec![],
        slots: vec![],
        ranges: (0..4097)
            .map(|index| ComponentRangeRecord {
                id: format!("r-{index}"),
                target: ComponentRangeTarget::Root,
                parent_id: None,
            })
            .collect(),
    };
    let html = String::from_utf8(inject(&document, "home/index.html").unwrap()).unwrap();
    assert!(html.contains("&quot;ranges&quot;:[]"));
    assert!(html.contains("&quot;error&quot;:&quot;limit&quot;"));
}
#[test]
fn reserved_authored_markers_and_missing_head_fail() {
    for (html, expected) in [
        (
            "<template data-mokly-frame-probe>{}</template>",
            "data-mokly-frame-probe",
        ),
        (
            "<a data-mokly-frame-probe-link=0 href='#a'>link</a>",
            "data-mokly-frame-probe-link",
        ),
    ] {
        assert!(
            matches!(inject(&document(html), "home/index.html"), Err(Error::FrameProbe { route, reason: FrameProbeFailure::Reserved { attribute } }) if route == "home/index.html" && attribute.as_str() == expected)
        );
    }
    let mut document = document("<p>Body</p>");
    document.tree.clear();
    document.usage = CatalogueUsage::Ready {
        instances: vec![],
        slots: vec![],
        ranges: vec![],
    };
    assert!(
        matches!(inject(&document, "headless/index.html"), Err(Error::FrameProbe { route, reason: FrameProbeFailure::Head }) if route == "headless/index.html")
    );
}

#[test]
fn check_reports_the_first_reserved_attribute_before_a_missing_head() {
    let mut document = document("");
    document.tree = vec![tree::element(
        "main",
        &[],
        vec![
            tree::element("a", &[("data-mokly-frame-probe-link", "0")], vec![]),
            tree::element("template", &[("data-mokly-frame-probe", "")], vec![]),
        ],
    )];
    assert!(matches!(
        check(&document, "headless/index.html"),
        Err(Error::FrameProbe {
            route,
            reason: FrameProbeFailure::Reserved { attribute },
        }) if route == "headless/index.html"
            && attribute.as_str() == "data-mokly-frame-probe-link"
    ));
}

#[test]
fn authored_live_map_is_reserved_even_when_the_writer_has_no_live_map() {
    let route = "home/index.html";
    let document = document("<template data-mokly-live-map></template>");
    assert!(matches!(
        inject(&document, route),
        Err(Error::FrameProbe {
            route: rejected,
            reason: FrameProbeFailure::Reserved { attribute },
        }) if rejected == route && attribute.as_str() == "data-mokly-live-map"
    ));
}

#[test]
fn check_requires_a_head_in_the_html_namespace() {
    let mut document = document("<p>Body</p>");
    check(&document, "home/index.html").unwrap();
    let mut foreign_head = tree::element("head", &[], vec![]);
    let Node::Element(head) = &mut foreign_head else {
        panic!("the fixture must have a head element");
    };
    head.namespace = "http://www.w3.org/2000/svg".into();
    document.tree = vec![foreign_head];
    assert!(matches!(
        check(&document, "headless/index.html"),
        Err(Error::FrameProbe { route, reason: FrameProbeFailure::Head }) if route == "headless/index.html"
    ));
}

#[test]
fn a_link_outside_the_wire_bounds_is_omitted_without_disabling_inspection() {
    let mut document = document("<a href='x'>Link</a>");
    fn attach(nodes: &mut [mokly_html::tree::Node]) {
        for node in nodes {
            if let mokly_html::tree::Node::Element(element) = node {
                if element.name == "a" {
                    element.navigation = Some(mokly_html::links::Reference {
                        source_route: "a".into(),
                        target: "x".repeat(257),
                        fragment: None,
                    });
                    element.set("data-mokly-link", "x".repeat(257));
                }
                attach(&mut element.children);
            }
        }
    }
    attach(&mut document.tree);
    let html = String::from_utf8(inject(&document, "home/index.html").unwrap()).unwrap();
    assert!(!html.contains("&quot;error&quot;"));
    assert!(html.contains("&quot;links&quot;:[]"));
    assert!(!html.contains("data-mokly-frame-probe-link"));
}
