//! HTML templates never take a number in an element map.

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_model::element_map::{ElementRow, MAX_ELEMENTS};

use crate::parse;

use super::{build, element_map_tests::composed};

#[test]
fn html_templates_and_their_content_have_no_element_numbers() {
    let cases = [
        ("div", " shadowrootmode='open'", 1_675_924_072),
        ("button", " shadowrootmode='open'", 3_077_758_795),
        ("div", "", 1_675_924_072),
    ];
    let actual = cases.map(|(host, attributes, _)| {
        let html = format!(
            "<body><{host}>A<template{attributes}>hidden<b>inert</b></template>B</{host}><p>After</p></body>"
        );
        let document = composed(parse::html(DeliveredHtml::document(&html)));
        let map = build(&document, MAX_ELEMENTS).unwrap();
        (map.count, map.tag_checksum, map.strings, map.rows)
    });
    let expected = cases.map(|(host, _, checksum)| {
        (
            2,
            checksum,
            vec![host.into(), "p".into()],
            vec![
                ElementRow(0, 0, None, None, None, None, None, 752_165_258),
                ElementRow(1, 0, None, None, None, None, None, 2_816_293_481),
            ],
        )
    });
    assert_eq!(
        actual, expected,
        "(host, template attributes, checksum) {cases:?}"
    );
}
