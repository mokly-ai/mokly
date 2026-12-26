//! Value paths and source locations through the rendered HTML repair.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Arc;

use mokly_catalogue::html_input::HtmlShape;
use mokly_catalogue::preparation::PreparedCatalogue;
use mokly_model::catalogue::EntryContent;
use unimock::Unimock;

use crate::html_arena::RenderedSource;
use crate::parse_result::ParsedBody;
use crate::pipeline::{locator::Locator, runner};
use crate::serialize;
use crate::tree::{Element, Node, walk};

use super::support;
use super::template_composition_tests::compose;

fn prepare(body: &str) -> PreparedCatalogue {
    support::prepare(
        BTreeMap::from([(
            PathBuf::from("/repo/specs/home.screen.html"),
            format!("---\ntitle: Home\nprops: {{ shown: true }}\n---\n{body}"),
        )]),
        Arc::new(Unimock::new(())),
    )
}

fn parsed(catalogue: &PreparedCatalogue) -> ParsedBody {
    let template = &catalogue.templates["home"];
    let EntryContent::Screen { visual, .. } = &catalogue.model.entries[0].content else {
        panic!("expected a screen")
    };
    let body = catalogue
        .render_template(template, &visual.prop_schema, &visual.props)
        .unwrap();
    let locator = Locator::authored(&template.source, &template.source_path);
    runner::rendered(
        HtmlShape::Fragment,
        RenderedSource {
            body: &body,
            locate: &|offset| locator.locate(template.body_offset + offset),
            name: &template.source_path,
        },
        false,
    )
}

fn element<'a>(nodes: &'a [Node], name: &str) -> &'a Element {
    walk(nodes)
        .find_map(|node| match node {
            Node::Element(element) if element.name == name => Some(element),
            _ => None,
        })
        .unwrap()
}

#[test]
fn plaintext_moved_ahead_of_a_table_keeps_the_authored_condition_as_text() {
    let catalogue = prepare(concat!(
        r#"<table><tr><td><span mokly-if="$shown">Cell</span></td></tr>"#,
        "<plaintext>Raw"
    ));
    let nodes = parsed(&catalogue).read().unwrap();

    assert_eq!(
        element(&nodes, "plaintext").children,
        [Node::Text(
            r#"Raw<table><tbody><tr><td><span mokly-if="$shown">Cell</span></td></tr></tbody></table>"#
                .into()
        )]
    );
}

#[test]
fn plaintext_under_a_formatting_clone_keeps_the_authored_condition_as_text() {
    let catalogue = prepare(r#"<p><a mokly-if="$shown" href="mock:home">Home</p><plaintext>Raw"#);
    let nodes = parsed(&catalogue).read().unwrap();
    let html = serialize::html(&nodes);

    assert!(
        html.contains(r#"<a mokly-if="$shown" href="mock:home">"#),
        "{html:?}"
    );
    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "plaintext").children,
        [Node::Text(
            r#"<a mokly-if="$shown" href="mock:home">Raw</a>"#.into()
        )]
    );
}

#[test]
fn value_path_before_terminal_plaintext_composes_without_repair_pass_reports() {
    let catalogue = prepare(r#"<div mokly-if="$shown">Visible</div><plaintext>Raw"#);
    let parsed = parsed(&catalogue);
    assert_eq!(
        parsed
            .repairs
            .iter()
            .filter(|repair| repair.location.is_none())
            .map(|repair| repair.message.as_ref())
            .collect::<Vec<_>>(),
        Vec::<&str>::new()
    );

    let document = compose(&catalogue, "home").unwrap();
    let div = element(&document.tree, "div");
    assert_eq!(div.get("mokly-if"), None);
    assert_eq!(div.children, [Node::Text("Visible".into())]);
}

#[test]
fn noscript_wrapper_does_not_displace_the_next_start_tags_annotations() {
    let catalogue = prepare(concat!(
        "<noscript><noscript>Inner</noscript><p>Outer</p></noscript>\n",
        r#"<div mokly-if="$shown">Visible</div><plaintext>Raw"#
    ));
    let nodes = parsed(&catalogue).read().unwrap();
    let wrapper = element(&nodes, "applet");
    assert!(wrapper.source.is_none());
    assert_eq!(wrapper.origin, None);
    let div = element(&nodes, "div");
    let source = div.source.as_ref().unwrap();
    assert_eq!(
        (source.path.as_str(), source.line, source.column),
        ("specs/home.screen.html", 6, 1)
    );
    assert_eq!(div.origin.as_deref(), Some("specs/home.screen.html:60"));

    let document = compose(&catalogue, "home").unwrap();
    assert_eq!(
        element(&document.tree, "div").children,
        [Node::Text("Visible".into())]
    );
}

#[test]
fn serializing_a_rendered_tree_writes_the_authored_path() {
    let catalogue = prepare(r#"<div mokly-if="$shown">Visible</div>"#);
    let nodes = parsed(&catalogue).read().unwrap();

    assert_eq!(
        serialize::html(&nodes),
        r#"<div mokly-if="$shown">Visible</div>"#
    );
}
