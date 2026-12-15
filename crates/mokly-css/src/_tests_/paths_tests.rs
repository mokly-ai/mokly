//! Escaped route segments preserve the exact source bytes.

use std::str;

use crate::paths::{escape_segment, portable};

#[test]
fn route_escape_decodes_to_the_original_utf8_bytes() {
    let source = ".café";
    let escaped = escape_segment(source);
    assert_eq!(escaped, "x~2e636166c3a9");
    assert!(portable(&escaped, true));

    let hex = escaped.strip_prefix("x~").unwrap();
    let decoded: Vec<_> = hex
        .as_bytes()
        .chunks(2)
        .map(|pair| u8::from_str_radix(str::from_utf8(pair).unwrap(), 16).unwrap())
        .collect();
    assert_eq!(decoded, source.as_bytes());
}
