//! Fallback text and elements stay within the outer HTML noscript.

use std::sync::Arc;

use html5ever::tendril::TendrilSink;
use html5ever::tree_builder::TreeBuilderOpts;
use html5ever::{ParseOpts, parse_document};
use mokly_catalogue::html_input::DeliveredHtml;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::element_map::{FNV1A_OFFSET_BASIS, extend_tag_checksum, tag_digest};
use unimock::Unimock;

use crate::composition::{ComposeRequest, Composed, Composer, HtmlComposer};
use crate::html_arena::Arena;
use crate::tree::{Node, walk};
use crate::{element_map, normalization, parse, serialize};

use super::support;

#[test]
fn noscript_component_plaintext_cannot_expose_markup_with_scripting_enabled() {
    for close in ["</noscript>", "</NoScript>", "</NOSCRIPT>"] {
        let payload = format!("Before {close}<img src=x onerror=alert(1)>After &amp;");
        let nodes = compose(
            "<noscript><ui-note></ui-note></noscript>",
            &format!("<plaintext>{payload}"),
        );
        let html = serialize::html(&nodes);
        assert_inert_and_stable(&html);
        assert!(html.contains(&payload.replacen('<', "&lt;", 1)), "{html}");
    }
}

#[test]
fn noscript_escaped_sibling_text_stays_inert_after_component_plaintext() {
    let nodes = compose(
        "<noscript><ui-note></ui-note>&lt;/NoScript&gt;&lt;img src=x onerror=alert(1)&gt;</noscript>",
        "<plaintext>Note",
    );
    let html = serialize::html(&nodes);
    assert!(
        html.contains("&lt;/NoScript><img src=x onerror=alert(1)>"),
        "{html}"
    );
    assert_inert_and_stable(&html);
}

#[test]
fn noscript_end_tags_split_between_component_and_sibling_text_stay_inert() {
    let nodes = compose(
        "<noscript><ui-note></ui-note>Script&gt;&lt;img src=x onerror=alert(1)&gt;</noscript>",
        "<plaintext>Note</No",
    );
    let html = serialize::html(&nodes);
    assert_inert_and_stable(&html);
    assert!(html.contains("Note&lt;/NoScript><img"), "{html}");
}

#[test]
fn noscript_later_comments_and_literal_end_tags_cannot_expose_markup() {
    for later in [
        "<!--</NoScript><img src=x onerror=alert(1)>-->",
        "<noscript></noscript>&lt;img src=x onerror=alert(1)&gt;",
    ] {
        let nodes = compose(
            &format!("<noscript><ui-note></ui-note>{later}</noscript>"),
            "<plaintext>Note",
        );
        let html = serialize::html(&nodes);
        assert_inert_and_stable(&html);
        assert!(
            html.to_ascii_lowercase().contains("&lt;/noscript>"),
            "{html}"
        );
    }
}

#[test]
fn noscript_raw_text_guard_ends_with_its_html_ancestor() {
    let nodes = parse::html(DeliveredHtml::document(
        "<!doctype html><html><head></head><body><noscript><xmp>Inside </NoScript><img src=x></xmp></noscript><plaintext>Outside </NoScript><img src=x>",
    ));
    let html = serialize::html(&nodes);
    assert!(html.contains("Inside &lt;/NoScript><img src=x>"), "{html}");
    assert!(html.contains("Outside </NoScript><img src=x>"), "{html}");
    assert_inert_and_stable(&html);
}

#[test]
fn foreign_noscript_elements_keep_ordinary_escaped_text() {
    for tag in ["svg", "math"] {
        let nodes = compose(
            &format!("<{tag}><noscript><ui-note></ui-note></noscript></{tag}>"),
            "<plaintext></NoScript><img src=x onerror=alert(1)>",
        );
        let html = serialize::html(&nodes);
        assert!(
            html.contains("&lt;/NoScript&gt;&lt;img src=x onerror=alert(1)&gt;"),
            "{html}"
        );
        assert!(walk(&nodes).any(|node| matches!(node, Node::Element(element) if element.name == "noscript" && !element.is_html())));
        assert_inert_and_stable(&html);
    }
}

#[test]
fn html_noscript_in_foreign_integration_points_guards_plaintext() {
    for (start, end) in [
        ("<svg><foreignObject>", "</foreignObject></svg>"),
        ("<math><mtext>", "</mtext></math>"),
    ] {
        let nodes = compose(
            &format!("{start}<noscript><ui-note></ui-note></noscript>{end}"),
            "<plaintext></NoScript><img src=x onerror=alert(1)>",
        );
        let html = serialize::html(&nodes);
        assert!(
            html.contains("&lt;/NoScript><img src=x onerror=alert(1)>"),
            "{html}"
        );
        assert_inert_and_stable(&html);
    }
}

#[test]
fn foreign_noscript_ancestor_does_not_change_html_plaintext_characters() {
    for (start, end) in [
        (
            "<svg><noscript><foreignObject>",
            "</foreignObject></noscript></svg>",
        ),
        ("<math><noscript><mtext>", "</mtext></noscript></math>"),
    ] {
        let nodes = compose(
            &format!("{start}<ui-note></ui-note>{end}"),
            "<plaintext></NoScript><img src=x onerror=alert(1)>",
        );
        let html = serialize::html(&nodes);
        assert!(
            html.contains("</NoScript><img src=x onerror=alert(1)>"),
            "{html}"
        );
        assert_inert_and_stable(&html);
    }
}

#[test]
fn nested_noscript_from_composition_keeps_element_numbers_in_both_modes() {
    for catalogue in [
        support::prepared_html(
            "<noscript><ui-note></ui-note><button>fallback</button></noscript><main>tail</main>",
            "<noscript id='inner'><p>inner</p></noscript>",
        ),
        support::prepared_html_with_front_matter(
            "<ui-note><noscript id='inner'><p>inner</p></noscript></ui-note><main>tail</main>",
            "<noscript><slot></slot><button>fallback</button></noscript>",
            "slots: [children]\n",
        ),
    ] {
        let document = compose_document(&catalogue);
        let published = serialize::html(&document.tree);
        let browser = with_scripting(&published);
        let tags = outside_fallback(&browser);
        assert_eq!(tags, ["noscript", "main"], "{published}");
        let off = parse::html(DeliveredHtml::document(&published));
        assert_eq!(outside_fallback(&off), tags, "{published}");
        let map = element_map::build(&document, 10).unwrap();
        assert_eq!(map.count, tags.len());
        assert_eq!(
            map.rows
                .iter()
                .map(|row| map.strings[row.0].as_str())
                .collect::<Vec<_>>(),
            tags
        );
        assert_eq!(
            map.tag_checksum,
            tags.iter()
                .map(|name| tag_digest(name))
                .fold(FNV1A_OFFSET_BASIS, extend_tag_checksum)
        );
        assert!(walk(&document.tree).any(|node| {
            let Node::Element(wrapper) = node else {
                return false;
            };
            wrapper.name == "applet"
                && matches!(
                    wrapper.children.as_slice(),
                    [Node::Element(inner)] if inner.name == "noscript" && inner.get("id") == Some("inner")
                )
        }));
        assert!(
            published.contains("<applet><noscript id=\"inner\"><p>inner</p></applet>"),
            "{published}"
        );
        assert_eq!(published.matches("<applet").count(), 1, "{published}");
        assert!(!published.contains(normalization::ATTRIBUTE), "{published}");
        assert!(walk(&document.tree).all(|node| {
            !matches!(node, Node::Element(element) if element.get(normalization::ATTRIBUTE).is_some())
        }));
        assert_eq!(serialize::html(&off), published);
        assert!(document.warnings.is_empty(), "{:?}", document.warnings);
    }
}

pub(super) fn outside_fallback(nodes: &[Node]) -> Vec<&str> {
    let body = walk(nodes)
        .find_map(|node| match node {
            Node::Element(element) if element.is_html() && element.name == "body" => Some(element),
            _ => None,
        })
        .unwrap();
    let mut pending: Vec<_> = body.children.iter().rev().collect();
    let mut names = Vec::new();
    while let Some(node) = pending.pop() {
        if let Node::Element(element) = node {
            names.push(element.name.as_str());
            if element.is_html() && element.name == "noscript" {
                continue;
            }
        }
        pending.extend(node.children().iter().rev());
    }
    names
}

pub(super) fn with_scripting(html: &str) -> Vec<Node> {
    parse_document(
        Arena::default(),
        ParseOpts {
            tree_builder: TreeBuilderOpts {
                scripting_enabled: true,
                ..Default::default()
            },
            ..Default::default()
        },
    )
    .one(html)
}

fn assert_inert_and_stable(html: &str) {
    let browser = with_scripting(html);
    assert!(
        !walk(&browser).any(|node| matches!(node, Node::Element(element) if element.name == "img")),
        "{html}"
    );
    let first = parse::html(DeliveredHtml::document(html));
    let second_bytes = serialize::html(&first);
    assert_eq!(html, second_bytes);
    let second = parse::html(DeliveredHtml::document(&second_bytes));
    assert_eq!(first, second);
    assert_eq!(second_bytes, serialize::html(&second));
}

fn compose(body: &str, component: &str) -> Vec<Node> {
    compose_document(&support::prepared_html(body, component)).tree
}

/// Compose and normalize the home screen of a prepared test catalogue.
pub(super) fn compose_document(catalogue: &PreparedCatalogue) -> Composed {
    let entry = catalogue
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap();
    let mut document = HtmlComposer {
        fragments: Arc::new(Unimock::new(())),
    }
    .compose(&ComposeRequest {
        catalogue,
        entry,
        viewport: Viewport::Mobile,
        color_scheme: ColorScheme::Light,
        stylesheets: vec![],
    })
    .unwrap();
    normalization::composed(&mut document, entry, catalogue).unwrap();
    document
}
