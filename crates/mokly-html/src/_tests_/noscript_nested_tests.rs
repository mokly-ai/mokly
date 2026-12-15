//! Nested fallback keeps its tree, with a wrapper where an end tag is needed.

use mokly_catalogue::html_input::DeliveredHtml;

use crate::normalization::{ATTRIBUTE, NOSCRIPT_WRAPPER_MARK};
use crate::tree::Node;
use crate::{parse, serialize};

use super::noscript_tests::with_scripting;

const FALLBACK_START: &str = "<noscript id=\"fallback\">";
const FALLBACK_END: &str = "</noscript><main>tail</main></body></html>";

#[test]
fn enclosing_end_tags_keep_the_nested_html_noscript() {
    for (open, close) in [
        ("<div><span>", "</span></div>"),
        ("<p>", "</p>"),
        ("<ol><li>", "</li></ol>"),
        ("<dl><dd>", "</dd></dl>"),
        ("<h2>", "</h2>"),
        ("<object>", "</object>"),
        ("<div><form>", "</form></div>"),
        ("<template><form>", "</form><i>kept</i></template>"),
        (
            "<template><svg><foreignObject>",
            "</foreignObject></svg></template>",
        ),
        (
            "<table><tbody><tr><td><svg><foreignObject>",
            "</foreignObject></svg></td></tr></tbody></table>",
        ),
    ] {
        let fallback =
            format!("{open}<noscript id='inner'>inner</noscript>{close}<button>fallback</button>");
        assert_fallback(&fallback, &fallback);
    }
}

#[test]
fn nested_html_noscript_with_no_enclosing_close_keeps_its_tag_inside_an_applet() {
    for (open, close) in [
        ("", ""),
        ("<span>", "</span>"),
        ("<form>", "</form>"),
        ("<div><b>", "</b></div>"),
        ("<div>", "<button>inside div</button></div>"),
        ("<div>", "<!--inside div--></div>"),
        ("<svg><foreignObject>", "</foreignObject></svg>"),
        ("<div><svg><foreignObject>", "</foreignObject></svg></div>"),
        (
            "<div><math><annotation-xml encoding='text/html'>",
            "</annotation-xml></math></div>",
        ),
    ] {
        let fallback = |inner: &str| format!("{open}{inner}{close}<button>fallback</button>");
        let inner = "<noscript id='inner'><em>inner</em></noscript>";
        assert_fallback(
            &fallback(inner),
            &fallback(&format!("<applet>{inner}</applet>")),
        );
    }
}

#[test]
fn nested_html_noscript_keeps_list_item_parents() {
    for list in ["ul", "ol"] {
        assert_list_fallback(list, "li", "li");
    }
}

#[test]
fn nested_html_noscript_keeps_definition_list_item_parents() {
    for (outer, inner) in [("dt", "dt"), ("dt", "dd"), ("dd", "dt"), ("dd", "dd")] {
        assert_list_fallback("dl", outer, inner);
    }
}

#[test]
fn nested_foreign_noscript_keeps_its_namespace_and_following_content() {
    for (root, group, child) in [("svg", "g", "circle"), ("math", "mrow", "mi")] {
        let fallback = format!(
            "<{root}><noscript><{child}>inner</{child}></noscript></{root}><button>fallback</button>"
        );
        assert_fallback(&fallback, &fallback);
        let fallback = |inner: &str| {
            format!("<{root}>{inner}<{child}>later</{child}></{root}><button>fallback</button>")
        };
        let inner = format!("<noscript id='inner'><{child}>inner</{child}></noscript>");
        assert_fallback(
            &fallback(&inner),
            &fallback(&format!("<{group}>{inner}</{group}>")),
        );
        let fallback = format!(
            "<{root}><noscript id='empty'/><{child}>later</{child}></{root}><button>fallback</button>"
        );
        assert_fallback(&fallback, &fallback);
    }
}

/// Insert the listed wrappers in a copy of the authored tree.
/// Compare every node after parsing, including the nested names, attributes, and sibling order.
#[test]
fn nested_noscript_round_trip_preserves_the_authored_tree_and_outer_boundary() {
    let cases: &[(&str, &[(&str, &str)])] = &[
        (
            "<ol><li>before<noscript id='inner'><li>nested</li></noscript>after</li><li>next</li></ol>",
            &[("inner", "applet")],
        ),
        (
            "<dl><dt>before<noscript id='inner'><dd>nested</dd></noscript>after</dt><dd>next</dd></dl>",
            &[("inner", "applet")],
        ),
        (
            "<p>before<noscript id='inner' data-mode='a &amp; b'><em>nested</em></noscript>after</p>",
            &[("inner", "applet")],
        ),
        (
            "<table><caption><noscript id='caption'>nested</noscript>after</caption><tbody><tr><td><noscript id='cell'>nested</noscript><em>after</em></td><td>next</td></tr></tbody></table>",
            &[("caption", "applet"), ("cell", "applet")],
        ),
        (
            "<b>before<noscript id='inner'><i>nested</i></noscript>after</b><i>next</i>",
            &[("inner", "applet")],
        ),
        (
            "<svg><noscript id='inner' data-mode='fallback'><title>nested</title><circle r='2'/></noscript><rect/></svg>",
            &[("inner", "g")],
        ),
        (
            "<math><noscript id='inner' mathvariant='normal'><mi>x</mi></noscript><mo>+</mo><mi>y</mi></math>",
            &[("inner", "mrow")],
        ),
        (
            "<svg><noscript id='svg-inner'><foreignObject><noscript id='html-inner'>nested</noscript></foreignObject></noscript><rect/></svg>",
            &[("svg-inner", "g"), ("html-inner", "applet")],
        ),
        (
            "<noscript id='inner'><noscript id='last'>nested</noscript></noscript><span>after</span>",
            &[("inner", "applet")],
        ),
        (
            "<noscript id='inner'><noscript id='middle'>nested</noscript>after inner</noscript><span>after wrapper</span>",
            &[("inner", "applet"), ("middle", "applet")],
        ),
        (
            "<div><noscript id='inner'>nested</noscript><!--mokly-normalize:0:end--></div>",
            &[("inner", "applet")],
        ),
    ];
    for (authored, wrappers) in cases {
        let tree = parse_fallback(authored);
        let mut expected = tree.clone();
        for (id, name) in *wrappers {
            wrap_noscript(&mut expected, id, name);
        }
        assert_fallback_tree(&tree, &expected);
    }
}

fn assert_list_fallback(list: &str, outer: &str, inner: &str) {
    let fallback = format!(
        "<{list}><{outer}><noscript id='inner'><{inner}>item</{inner}></noscript><span>label</span></{outer}></{list}>"
    );
    let tree = parse_fallback(&fallback);
    let mut expected = tree.clone();
    wrap_noscript(&mut expected, "inner", "applet");
    assert_fallback_tree(&tree, &expected);
}

fn wrap_noscript(nodes: &mut [Node], id: &str, name: &str) {
    let node = by_id_mut(nodes, id);
    let inner = node.take_element().expect("nested element");
    assert_eq!(inner.name, "noscript");
    let Node::Element(wrapper) = node else {
        unreachable!();
    };
    wrapper.name = name.into();
    wrapper.namespace.clone_from(&inner.namespace);
    wrapper.children.push(Node::Element(inner));
}

fn by_id_mut<'a>(nodes: &'a mut [Node], id: &str) -> &'a mut Node {
    let mut pending: Vec<_> = nodes.iter_mut().collect();
    while let Some(node) = pending.pop() {
        if matches!(node, Node::Element(element) if element.get("id") == Some(id)) {
            return node;
        }
        if let Some(children) = node.children_mut() {
            pending.extend(children);
        }
    }
    panic!("missing element with id {id}");
}

fn assert_fallback(authored: &str, expected: &str) {
    assert_fallback_tree(&parse_fallback(authored), &parse_fallback(expected));
}

fn parse_fallback(fallback: &str) -> Vec<Node> {
    let page =
        format!("<!doctype html><html><head></head><body>{FALLBACK_START}{fallback}{FALLBACK_END}");
    parse::html(DeliveredHtml::document(&page))
}

fn assert_fallback_tree(tree: &[Node], expected: &[Node]) {
    let escaped = serialize::for_normalization(tree, true).html;
    let wrapper_mark = format!(" {ATTRIBUTE}=\"{NOSCRIPT_WRAPPER_MARK}\"");
    for html in [serialize::html(tree), escaped.replace(&wrapper_mark, "")] {
        let off = parse::html(DeliveredHtml::document(&html));
        assert_eq!(off, expected, "{html}");
        assert_scripting_on(&html, expected.to_vec());
        assert_eq!(serialize::html(&off), html);
    }
}

fn assert_scripting_on(html: &str, mut expected: Vec<Node>) {
    let raw = html
        .split_once(FALLBACK_START)
        .and_then(|(_, rest)| rest.strip_suffix(FALLBACK_END))
        .expect("serialized fallback ends before the tail");
    assert!(!raw.to_ascii_lowercase().contains("</noscript"), "{html}");
    let fallback = by_id_mut(&mut expected, "fallback");
    *fallback.children_mut().unwrap() = vec![Node::Text(raw.into())];
    assert_eq!(with_scripting(html), expected, "{html}");
}
