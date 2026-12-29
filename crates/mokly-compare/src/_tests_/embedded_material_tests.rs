//! `srcdoc` documents compare by their canonical form at each depth.

use std::sync::Arc;

use mokly_html::tree::{self, Node};
use mokly_model::namespace::generated;

use crate::embedded_material::{MAX_DEPTH, holds_base};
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
            based: holds_base(nodes),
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
}

#[test]
fn the_move_hash_of_a_srcdoc_document_reads_the_bytes_of_its_images_only() {
    let hash = |value: &str, name: &str, digest: &str| {
        let route = generated(&format!("home/{name}"));
        let projection = Projection {
            route: generated(BEFORE),
            resources: Arc::new([(route, digest.to_owned())].into()),
            ..Projection::default()
        };
        fingerprint(&canonical(&view(value, 1), &projection))
    };
    let image = hash("<img src=a.svg>", "a.svg", "one");
    assert_eq!(image, hash("<img src=./b.svg>", "b.svg", "one"));
    assert_ne!(image, hash("<img src=a.svg>", "a.svg", "two"));
    for (value, name) in [
        ("<link rel=preload href=a.svg>", "a.svg"),
        ("<iframe src=a.css></iframe>", "a.css"),
    ] {
        assert_eq!(hash(value, name, "one"), hash(value, name, "two"));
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
