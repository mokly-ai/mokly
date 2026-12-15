//! Lazy catalogue-index coverage for logical link rewriting.

use std::cell::OnceCell;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_model::axes::{ColorScheme, Viewport};

use crate::parse;
use crate::tree::Node;

#[test]
fn catalogue_index_is_lazy_and_rewrites_the_first_logical_link() {
    let prepared = super::super::support::prepared_html("<p>Source</p>", "<p>Note</p>");
    let source = prepared
        .model
        .entries
        .iter()
        .find(|entry| entry.metadata.path == "home")
        .unwrap()
        .clone();
    let mut target = source.clone();
    target.metadata.path = "details".into();
    let entries = [source.clone(), target];
    let context = super::LinkContext {
        entries: &entries,
        index: OnceCell::new(),
        source: &source,
        route: "home/index.mobile.html",
        viewport: Viewport::Mobile,
        scheme: ColorScheme::Light,
        base_target: None,
    };
    let mut plain_nodes = parse::html(DeliveredHtml::fragment(
        "<p>Plain</p><a href='../details/index.html' data-nav-href='#top'>Native</a>",
    ));
    let mut references = Vec::new();
    super::walk(&mut plain_nodes, &context, &mut references).unwrap();
    assert!(context.index.get().is_none());

    let mut nodes = parse::html(DeliveredHtml::fragment("<a href='mock:details'>Go</a>"));
    super::walk(&mut nodes, &context, &mut references).unwrap();

    assert!(context.index.get().is_some());

    let Node::Element(element) = &nodes[0] else {
        panic!("expected an anchor element");
    };
    assert_eq!(element.get("href"), Some("../details/index.mobile.html"));
    assert_eq!(element.get("data-mokly-link"), Some("details"));
}
