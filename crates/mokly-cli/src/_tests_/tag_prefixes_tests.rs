//! Removing the implementation tags of a library text gives the text of the
//! string rule, and the fixed words that the rule keeps whole stay fixed. What
//! the rule keeps of an escaped value stays raw and keeps its escape.

use mokly_model::escaped_input::{Escape, EscapedInput};
use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::tag_prefixes::without_prefixes;

fn input(text: &str) -> MessagePart {
    MessagePart::Input(text.into())
}

#[test]
fn removing_tags_keeps_whole_fixed_parts_and_cuts_the_text_as_the_string_rule_does() {
    let cases = [
        (
            "a crate tag before fixed words and a value",
            MessageText::from(fixed!("[mokly-catalogue/config-missing] "))
                .fixed(fixed!("no mokly.config.json found; searched: "))
                .input("/repo, /"),
            vec![
                MessagePart::Fixed(fixed!("no mokly.config.json found; searched: ")),
                input("/repo, /"),
            ],
        ),
        (
            "a tag inside a value",
            MessageText::from(fixed!("[mokly-catalogue/runtime] "))
                .input("[mokly-model/runtime] sidecar exited"),
            vec![input("sidecar exited")],
        ),
        (
            "a tag that a value opens and fixed words close",
            MessageText::new().input("a [mokly-x").fixed(fixed!("] b")),
            vec![input("a "), input("b")],
        ),
        (
            "an open tag of a value that reaches through a crate tag",
            MessageText::new()
                .input("x [mokly-")
                .fixed(fixed!("[mokly-catalogue/internal] ")),
            vec![input("x ")],
        ),
        (
            "an open tag without an end",
            MessageText::new()
                .input("[mokly-open")
                .fixed(fixed!(" words")),
            vec![input("[mokly-open"), MessagePart::Fixed(fixed!(" words"))],
        ),
        (
            "a tag inside an escaped value",
            MessageText::from(fixed!("[mokly-static] "))
                .escaped_input("a[mokly-x] \"b\n", Escape::Json),
            vec![MessagePart::Escaped(Box::new(EscapedInput::new(
                "a\"b\n",
                Escape::Json,
            )))],
        ),
    ];
    for (case, text, expected) in cases {
        assert_eq!(
            without_prefixes(&text).parts(),
            expected.as_slice(),
            "{case}"
        );
    }
}
