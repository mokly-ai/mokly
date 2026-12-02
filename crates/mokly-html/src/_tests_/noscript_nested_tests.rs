//! Published nested fallback retains its tree or uses a namespace-specific container.

use mokly_catalogue::html_input::DeliveredHtml;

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
fn nested_html_noscript_with_no_enclosing_close_becomes_a_span() {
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
        assert_fallback(&fallback("noscript"), &fallback("span"));
    }
}

#[test]
fn nested_foreign_noscript_keeps_its_namespace_and_following_content() {
    for (root, group, child) in [("svg", "defs", "circle"), ("math", "mrow", "mi")] {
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

fn assert_fallback(authored: &str, expected: &str) {
    let page =
        |fallback| format!("<!doctype html><body><noscript>{fallback}</noscript><main>tail</main>");
    let tree = parse::html(DeliveredHtml::document(&page(authored)));
    let expected = parse::html(DeliveredHtml::document(&page(expected)));
    for html in [
        serialize::html(&tree),
        serialize::document_with_options(&tree, true, false).html,
    ] {
        let off = parse::html(DeliveredHtml::document(&html));
        let on = with_scripting(&html);
        assert_eq!(outside_fallback(&on), outside_fallback(&off), "{html}");
        assert_eq!(outside_fallback(&off), ["noscript", "main"], "{html}");
        assert_eq!(off, expected, "{html}");
        assert_eq!(serialize::html(&off), html);
    }
}
