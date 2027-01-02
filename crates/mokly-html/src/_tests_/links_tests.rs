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

#[test]
fn a_link_of_an_earlier_compile_names_the_likely_cause() {
    let prepared = super::super::support::prepared_html("<p>Source</p>", "<p>Note</p>");
    let message = |target: &str| {
        let mut nodes = parse::html(DeliveredHtml::fragment(&format!(
            "<a href='mock:{target}'>Go</a>"
        )));
        super::rewrite(
            &mut nodes,
            &prepared.model.entries,
            &prepared.model.entries[0],
            "home/index.mobile.html",
            Viewport::Mobile,
            ColorScheme::Light,
        )
        .unwrap_err()
        .to_string()
    };
    let hint = "; the code can belong to an earlier compile, so remove its event listener when the module runs again";
    let token = "0a".repeat(24);

    for target in ["", "#part"].map(|end| format!("mokly-earlier-compile-{token}{end}")) {
        assert!(message(&target).ends_with(&format!(
            "link target mokly-earlier-compile-{token} does not exist{hint}"
        )));
    }
    for target in [
        "nowhere".to_owned(),
        format!("mokly-reference-{token}"),
        "mokly-earlier-compile-notes".to_owned(),
    ] {
        assert!(message(&target).ends_with(&format!("link target {target} does not exist")));
    }
}
