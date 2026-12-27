//! Texts compare and sort by their joined text, whatever their parts, so
//! warnings keep their order and deduplicate by their text. A part that does
//! not print adds nothing to the joined text.

use std::cmp::Ordering;

use crate::escaped_input::Escape;
use crate::fixed;

use super::{MessagePart, MessageText};

#[test]
fn texts_compare_and_sort_by_their_joined_text_only() {
    let cases = [
        (
            "a stored text of one input part and the parts of its producer",
            MessageText::new().input("prop \"hero\" is not read by the body"),
            MessageText::new()
                .fixed(fixed!("prop "))
                .input("\"hero\"")
                .fixed(fixed!(" is not read by the body")),
            Ordering::Equal,
        ),
        (
            "an escaped value and the input of its printed text",
            MessageText::new()
                .fixed(fixed!("path \""))
                .escaped_input("a\"b\n", Escape::Json)
                .fixed(fixed!("\"")),
            MessageText::new().input("path \"a\\\"b\\n\""),
            Ordering::Equal,
        ),
        (
            "a text with parts that do not print and the same text without them",
            MessageText::new()
                .left_out(MessagePart::Fixed(fixed!("[mokly-x] ")))
                .input("a")
                .left_out(MessagePart::Input("  ".into()))
                .input("b"),
            MessageText::new().input("ab"),
            Ordering::Equal,
        ),
        (
            "an input part and a shorter fixed part with a greater text",
            MessageText::new().input("ab"),
            MessageText::new().fixed(fixed!("b")),
            Ordering::Less,
        ),
        (
            "a text that continues past the edge of a part",
            MessageText::new().fixed(fixed!("a")).input("c"),
            MessageText::new().fixed(fixed!("ab")),
            Ordering::Greater,
        ),
        (
            "a text and a longer text that starts with it",
            MessageText::new().fixed(fixed!("ab")),
            MessageText::new().fixed(fixed!("a")).input("bc"),
            Ordering::Less,
        ),
    ];
    for (case, left, right, expected) in cases {
        assert_eq!(left.partial_cmp(&right), Some(expected), "{case}");
        assert_eq!(left.cmp(&right), expected, "{case}");
        assert_eq!(left == right, expected == Ordering::Equal, "{case}");
    }
}

#[test]
fn text_equals_the_str_of_its_joined_text() {
    let text = MessageText::new()
        .fixed(fixed!("prop "))
        .input("\"hero\"")
        .fixed(fixed!(" is not read by the body"));
    assert_eq!(text, "prop \"hero\" is not read by the body");
    assert_ne!(text, "prop \"hero\"");
    assert_eq!(text.joined(), "prop \"hero\" is not read by the body");
}

#[test]
fn each_part_is_as_small_as_a_plain_input_part() {
    assert_eq!(size_of::<MessagePart>(), size_of::<String>());
}
