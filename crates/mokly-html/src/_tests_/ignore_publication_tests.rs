//! A Review-ignore region publishes no marker, so it changes no published byte around its content.

use mokly_catalogue::html_input::DeliveredHtml;

use crate::tree::{Node, RegionKind};
use crate::{parse, serialize, support};

use super::noscript_tests::compose_document;

#[test]
fn an_ignore_region_adds_no_wrapper_to_a_nested_noscript_and_keeps_its_place() {
    for (fallback, published, tree) in [
        (
            "<div><mokly-ignore id='a'><noscript>one</noscript></mokly-ignore></div>",
            "<div><noscript>one</div>",
            "div(a[noscript(one)])",
        ),
        (
            "<div><noscript>one</noscript><mokly-ignore id='a'></mokly-ignore></div>",
            "<div><noscript>one</div>",
            "div(noscript(one) a[])",
        ),
        (
            "<div><mokly-ignore id='a'><noscript><mokly-ignore id='b'><noscript>one</noscript></mokly-ignore></noscript></mokly-ignore></div>",
            "<div><noscript><noscript>one</div>",
            "div(a[noscript(b[noscript(one)])])",
        ),
        (
            "<svg><mokly-ignore id='a'><noscript><circle></circle></noscript></mokly-ignore></svg>",
            "<svg><noscript><circle></circle></svg>",
            "svg(a[noscript(circle())])",
        ),
        (
            "<math><mokly-ignore id='a'><noscript><mi>x</mi></noscript></mokly-ignore></math>",
            "<math><noscript><mi>x</mi></math>",
            "math(a[noscript(mi(x))])",
        ),
        (
            "<svg><noscript><mokly-ignore id='a'></mokly-ignore></noscript><rect></rect></svg>",
            "<svg><noscript/><rect></rect></svg>",
            "svg(noscript(a[]) rect())",
        ),
        (
            "<div><mokly-ignore id='a'><span><noscript>one</noscript></span></mokly-ignore><mokly-ignore id='b'></mokly-ignore></div>",
            "<div><span><noscript>one</span></div>",
            "div(a[span(noscript(one))] b[])",
        ),
        (
            "<ul><li><mokly-ignore id='a'><form><label><mokly-ignore id='b'><noscript>one</noscript></mokly-ignore></label></form></mokly-ignore></li></ul>",
            "<ul><li><form><label><noscript>one</label></form></li></ul>",
            "ul(li(a[form(label(b[noscript(one)]))]))",
        ),
        (
            "<div><mokly-ignore id='a'><noscript>one</noscript></mokly-ignore>two</div>",
            "<div><applet><noscript>one</applet>two</div>",
            "div(a[applet(noscript(one))] two)",
        ),
    ] {
        assert_published(
            &format!("<noscript>{fallback}</noscript>"),
            &format!("<noscript>{published}</noscript>"),
            &format!("noscript({tree})"),
        );
    }
}

#[test]
fn an_ignore_region_that_parser_repair_moves_into_a_nested_noscript_stays_whole() {
    let catalogue = support::prepared_html(
        "<noscript><div><p><ui-note></ui-note><noscript></noscript></p><mokly-ignore id='a'>two</mokly-ignore></div></noscript>",
        "<div>Note</div>",
    );
    let document = compose_document(&catalogue);
    assert_eq!(document.warnings.len(), 1);
    assert_eq!(
        outline(body_of(&document.tree)),
        "noscript(div(p() div(Note) noscript(p() a[two])))"
    );
}

#[test]
fn an_ignore_region_keeps_the_leading_line_feed_of_preformatted_text() {
    for (body, published, tree) in [
        (
            "<pre><mokly-ignore id='a'>\none</mokly-ignore></pre>",
            "<pre>\n\none</pre>",
            "pre(a[\none])",
        ),
        (
            "<listing><mokly-ignore id='a'><mokly-ignore id='b'>\none</mokly-ignore></mokly-ignore></listing>",
            "<listing>\n\none</listing>",
            "listing(a[b[\none]])",
        ),
        (
            "<pre><mokly-ignore id='a'></mokly-ignore>\none</pre>",
            "<pre>\n\none</pre>",
            "pre(a[] \none)",
        ),
        (
            "<pre><mokly-ignore id='a'><b>\none</b></mokly-ignore></pre>",
            "<pre><b>\none</b></pre>",
            "pre(a[b(\none)])",
        ),
    ] {
        assert_published(body, published, tree);
    }
}

#[test]
fn literal_text_after_a_component_plaintext_gets_no_extra_line_feed() {
    let catalogue = support::prepared_html(
        "<ui-note></ui-note><pre><mokly-ignore id='a'>\none</mokly-ignore></pre>",
        "<plaintext>Note",
    );
    let html = serialize::html(&compose_document(&catalogue).tree);
    assert!(html.contains("Note<pre>\none</pre>"), "{html}");
}

/// Compose a home screen, and check its bytes, its regions, and a second parse of its bytes.
fn assert_published(body: &str, published: &str, tree: &str) {
    let catalogue = support::prepared_html(body, "<p>Note</p>");
    let document = compose_document(&catalogue);
    assert_eq!(document.warnings, [], "{body}");
    assert_eq!(outline(body_of(&document.tree)), tree, "{body}");
    let html = serialize::html(&document.tree);
    let (_, content) = html.split_once("<body>").unwrap();
    assert_eq!(content, format!("{published}</body></html>"), "{body}");
    let browser = parse::html(DeliveredHtml::document(&html));
    assert_eq!(serialize::html(&browser), html, "{body}");
}

fn body_of(nodes: &[Node]) -> &[Node] {
    crate::tree::walk(nodes)
        .find_map(|node| match node {
            Node::Element(element) if element.name == "body" => Some(&element.children),
            _ => None,
        })
        .unwrap()
}

/// Elements with their children in parentheses, and ignore regions with theirs in brackets.
fn outline(nodes: &[Node]) -> String {
    let parts: Vec<_> = nodes
        .iter()
        .map(|node| match node {
            Node::Text(text) => text.clone(),
            Node::Element(element) => format!("{}({})", element.name, outline(&element.children)),
            Node::Region { region, children } => {
                let RegionKind::Ignore { id, .. } = &region.kind else {
                    panic!("unexpected region {region:?}");
                };
                format!("{id}[{}]", outline(children))
            }
            Node::Comment(_) | Node::Doctype(_) => panic!("unexpected node"),
        })
        .collect();
    parts.join(" ")
}
