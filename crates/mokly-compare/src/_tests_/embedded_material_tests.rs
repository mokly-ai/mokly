//! `srcdoc` documents compare by their canonical form at each depth.

use std::sync::Arc;

use mokly_html::embeds;
use mokly_html::tree::{self, Node};
use mokly_model::namespace::generated;

use crate::embedded_material::{EntryValues, MAX_DEPTH};
use crate::material::{Projection, canonical};
use crate::material_traits::fingerprint;

const BEFORE: &str = "home/index.html";
const AFTER: &str = "nested/home/index.html";

/// The view that holds `value` below `depth` iframes.
fn view(value: &str, depth: usize) -> Vec<Node> {
    let mut value = value.to_owned();
    for _ in 1..depth {
        let escaped = value.replace('&', "&amp;").replace('"', "&quot;");
        value = format!("<iframe srcdoc=\"{escaped}\"></iframe>");
    }
    vec![tree::element("iframe", &[("srcdoc", &value)], vec![])]
}

/// Whether the two views are equal, after a check that equal views share their hash.
#[track_caller]
fn equal([before, after]: [&[Node]; 2], routes: [&str; 2]) -> bool {
    let side = |nodes, route| {
        let projection = Projection {
            route: generated(route),
            based: embeds::first_base_href(nodes).is_some(),
            ..Projection::default()
        };
        canonical(nodes, &projection)
    };
    let before = side(before, routes[0]);
    let after = side(after, routes[1]);
    let equal = before == after;
    if equal {
        assert_eq!(fingerprint(&before), fingerprint(&after));
    }
    equal
}

#[test]
fn a_move_to_another_depth_keeps_the_urls_of_a_srcdoc_document_equal() {
    for depth in [1, 2, MAX_DEPTH] {
        for (before, after) in [
            (
                "<img src='../a.svg?v=1#x'>",
                "<img src='../../a.svg?v=1#x'>",
            ),
            (
                "<img srcset='../a.svg 1x, ../b.svg 2x'>",
                "<img srcset='../../a.svg 1x, ../../b.svg 2x'>",
            ),
            (
                "<p style='background:url(../a.svg)'>T</p>",
                "<p style='background:url(../../a.svg)'>T</p>",
            ),
            (
                "<style>p{background:url(../a.svg)}</style>",
                "<style>p{background:url(../../a.svg)}</style>",
            ),
            (
                "<template><base href='https://x.test/'></template><img src='../a.svg'>",
                "<template><base href='https://x.test/'></template><img src='../../a.svg'>",
            ),
            (
                "<svg><base href='https://x.test/'/></svg><img src='../b/.'>",
                "<svg><base href='https://x.test/'/></svg><img src='../../b/./.'>",
            ),
            (
                "<p title=a class=b>T &amp; U</p>",
                "<html><body><p class=b  title='a'>T\n &#38; U</p>",
            ),
        ] {
            let views = [view(before, depth), view(after, depth)];
            assert!(
                equal([&views[0], &views[1]], [BEFORE, AFTER]),
                "{depth} {before}"
            );
        }
    }
}

#[test]
fn a_change_inside_a_srcdoc_document_stays_a_change_at_each_depth() {
    for depth in [1, 2, MAX_DEPTH, MAX_DEPTH + 1, 12] {
        for (before, after) in [
            ("<p>A</p>", "<p>B</p>"),
            ("<img src=a.svg>", "<img src=b.svg>"),
            ("<img src=a.svg?v=1>", "<img src=a.svg?v=2>"),
            ("<a href=a.html#one>T</a>", "<a href=a.html#two>T</a>"),
            ("<img src=a%23b.svg>", "<img src=a#b.svg>"),
            ("<img src=a.svg>", "<img src=a.svg/.>"),
            ("<img src=a.svg>", "<img src=a.svg/b/%2e%2E>"),
            ("<xmp>A B</xmp>", "<xmp>A  B</xmp>"),
            ("<listing>A B</listing>", "<listing>A  B</listing>"),
            ("<plaintext>A B", "<plaintext>A  B"),
            (
                "<p>A<table><tr><td>B</table>",
                "<p>A<table><tr><td>B</table></p>",
            ),
            ("<p class=a>T</p>", "<p class=b>T</p>"),
            ("<p style='color:red'>T</p>", "<p style='color:blue'>T</p>"),
            (
                "<head><style>p{color:red}</style>",
                "<head><style>p{color:blue}</style>",
            ),
            ("<script>a()</script>", "<script>b()</script>"),
            ("<a data-mokly-link=a>T</a>", "<a data-mokly-link=b>T</a>"),
            (
                "<mokly-ignore id=a>A</mokly-ignore>",
                "<mokly-ignore id=a>B</mokly-ignore>",
            ),
            (
                "<template><p>A</p></template>",
                "<template><p>B</p></template>",
            ),
            ("<noscript>A</noscript>", "<noscript>B</noscript>"),
            ("<p>A<b>B", "<p>A<i>B"),
            ("", "<p>A</p>"),
        ] {
            let views = [view(before, depth), view(after, depth)];
            assert!(
                !equal([&views[0], &views[1]], [BEFORE, BEFORE]),
                "{depth} {before}"
            );
        }
    }
    let absent = [tree::element("iframe", &[], vec![])];
    assert!(!equal([&view("", 1), &absent], [BEFORE, BEFORE]));
}

#[test]
fn an_outermost_srcdoc_value_with_equal_text_stays_equal_after_a_move() {
    for value in ["<a href='#top'>T</a>", "<a href=other.html>T</a>"] {
        let views = view(value, 1);
        assert!(equal([&views, &views], [BEFORE, AFTER]), "{value}");
    }
    let nested = "<iframe srcdoc='<a href=other.html>T</a>'></iframe>";
    let [before, after] = ["<p>T</p>", "<p >T</p>"].map(|text| view(&format!("{text}{nested}"), 1));
    assert!(equal([&before, &after], [BEFORE, BEFORE]));
    assert!(!equal([&before, &after], [BEFORE, AFTER]));
}

/// The move hash of a view with `value`, and its values, when each named file has a digest.
fn hashed(value: &str, files: &[(&str, &str)]) -> (String, EntryValues) {
    let files = files.iter();
    let resources = files.map(|(name, digest)| (format!("static/{name}"), (*digest).to_owned()));
    let projection = Projection {
        route: "static/home/index.html".into(),
        resources: Arc::new(resources.collect()),
        ..Projection::default()
    };
    let nodes = canonical(&view(value, 1), &projection);
    let mut values = EntryValues::default();
    values.add(&nodes);
    (fingerprint(&nodes), values)
}

#[test]
fn a_pair_stays_possible_only_with_equal_text_or_equal_files_in_each_srcdoc_value() {
    let [image, respelled] = ["<img src=../a.svg>", "<img src=../b/../a.svg>"];
    let one = hashed(image, &[("a.svg", "one")]);
    for (value, digest, possible) in [
        (image, "two", true),
        (respelled, "one", true),
        (respelled, "two", false),
    ] {
        let other = hashed(value, &[("a.svg", digest)]);
        assert_eq!(one.0, other.0, "{value} {digest}");
        assert_eq!(one.1.can_equal(&other.1), possible, "{value} {digest}");
    }
    let mut ignoring = hashed(respelled, &[("a.svg", "two")]).1;
    ignoring.ignores = true;
    assert!(one.1.can_equal(&ignoring) && ignoring.can_equal(&one.1));
}

#[test]
fn the_move_hash_reads_all_but_the_urls_of_a_srcdoc_value() {
    for (before, after) in [
        (
            "<style>p{background:url(a.svg);color:red}</style>",
            "<style>p{background:url(a.svg);color:blue}</style>",
        ),
        ("<img srcset='a.svg 1x'>", "<img srcset='a.svg 2x'>"),
    ] {
        assert_ne!(hashed(before, &[]).0, hashed(after, &[]).0, "{before}");
    }
}

#[test]
fn a_srcdoc_document_that_a_base_url_redirects_keeps_its_urls_as_written() {
    let [before, after] = ["<img src='../a.svg'>", "<img src='../../a.svg'>"];
    let base = |href: &str| tree::element("base", &[("href", href)], vec![]);
    let inner = |image: &str| view(&format!("<base href='https://x.test/a/b/'>{image}"), 1);
    assert!(!equal([&inner(before), &inner(after)], [BEFORE, AFTER]));
    let outer = |image: &str| {
        let mut nodes = view(image, 1);
        nodes.insert(0, base("https://x.test/a/b/"));
        nodes
    };
    assert!(!equal([&outer(before), &outer(after)], [BEFORE, AFTER]));
}

#[test]
fn a_srcdoc_value_past_the_depth_limit_compares_as_text() {
    let values = |depth| [view("<p>A</p>", depth), view("<p >A</p>", depth)];
    let [before, after] = values(MAX_DEPTH);
    assert!(equal([&before, &after], [BEFORE, BEFORE]));
    let [before, after] = values(MAX_DEPTH + 1);
    assert!(!equal([&before, &after], [BEFORE, BEFORE]));
}
