//! Published nested fallback retains its tree or uses a namespace-specific container.

use mokly_catalogue::html_input::DeliveredHtml;

use crate::tree::Node;
use crate::{parse, serialize};

use super::noscript_tests::{outside_fallback, with_scripting};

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
fn nested_html_noscript_with_no_enclosing_close_becomes_an_applet() {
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
        let fallback = |name| {
            format!(
                "{open}<{name} id='inner'><em>inner</em></{name}>{close}<button>fallback</button>"
            )
        };
        assert_fallback(&fallback("noscript"), &fallback("applet"));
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
    for (root, group, child) in [("svg", "mokly-noscript", "circle"), ("math", "mrow", "mi")] {
        let fallback = format!(
            "<{root}><noscript><{child}>inner</{child}></noscript></{root}><button>fallback</button>"
        );
        assert_fallback(&fallback, &fallback);
        let fallback = |name| {
            format!(
                "<{root}><{name} id='inner'><{child}>inner</{child}></{name}><{child}>later</{child}></{root}><button>fallback</button>"
            )
        };
        assert_fallback(&fallback("noscript"), &fallback(group));
        let fallback = format!(
            "<{root}><noscript id='empty'/><{child}>later</{child}></{root}><button>fallback</button>"
        );
        assert_fallback(&fallback, &fallback);
    }
}

fn assert_list_fallback(list: &str, outer: &str, inner: &str) {
    let fallback = format!(
        "<{list}><{outer}><noscript id='inner'><{inner}>item</{inner}></noscript><span>label</span></{outer}></{list}>"
    );
    let tree = parse_fallback(&fallback);
    let mut expected = tree.clone();
    let mut pending: Vec<_> = expected.iter_mut().collect();
    let nested = loop {
        let Node::Element(element) = pending.pop().expect("nested HTML noscript") else {
            continue;
        };
        if element.name == "noscript" && element.get("id") == Some("inner") {
            break element;
        }
        pending.extend(&mut element.children);
    };
    nested.name = "applet".into();
    assert_fallback_tree(&tree, &expected);
}

fn assert_fallback(authored: &str, expected: &str) {
    assert_fallback_tree(&parse_fallback(authored), &parse_fallback(expected));
}

fn parse_fallback(fallback: &str) -> Vec<Node> {
    let page = format!("<!doctype html><body><noscript>{fallback}</noscript><main>tail</main>");
    parse::html(DeliveredHtml::document(&page))
}

fn assert_fallback_tree(tree: &[Node], expected: &[Node]) {
    for html in [
        serialize::html(tree),
        serialize::document_with_options(tree, true, false).html,
    ] {
        let off = parse::html(DeliveredHtml::document(&html));
        let on = with_scripting(&html);
        assert_eq!(outside_fallback(&on), outside_fallback(&off), "{html}");
        assert_eq!(outside_fallback(&off), ["noscript", "main"], "{html}");
        assert_eq!(off, expected, "{html}");
        assert_eq!(serialize::html(&off), html);
    }
}
