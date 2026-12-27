//! Removing the implementation tags of a library text gives the text of the
//! string rule, and the fixed words that the rule keeps whole stay fixed. What
//! the rule keeps of an escaped value stays raw and keeps its escape. What the
//! rule cuts stays in place as a part that does not print.

use mokly_model::escaped_input::{Escape, EscapedInput};
use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::tag_prefixes::without_prefixes;

fn input(text: &str) -> MessagePart {
    MessagePart::Input(text.into())
}

fn left_out(part: MessagePart) -> MessagePart {
    MessagePart::LeftOut(Box::new(part))
}

fn escaped(text: &str, escape: Escape) -> MessagePart {
    MessagePart::Escaped(Box::new(EscapedInput::new(text, escape)))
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
                left_out(MessagePart::Fixed(fixed!(
                    "[mokly-catalogue/config-missing] "
                ))),
                MessagePart::Fixed(fixed!("no mokly.config.json found; searched: ")),
                input("/repo, /"),
            ],
        ),
        (
            "a tag inside a value",
            MessageText::from(fixed!("[mokly-catalogue/runtime] "))
                .input("[mokly-model/runtime] sidecar exited"),
            vec![
                left_out(MessagePart::Fixed(fixed!("[mokly-catalogue/runtime] "))),
                left_out(input("[mokly-model/runtime] ")),
                input("sidecar exited"),
            ],
        ),
        (
            "a tag that a value opens and fixed words close",
            MessageText::new().input("a [mokly-x").fixed(fixed!("] b")),
            vec![
                input("a "),
                left_out(input("[mokly-x")),
                left_out(input("] ")),
                input("b"),
            ],
        ),
        (
            "an open tag of a value that reaches through a crate tag",
            MessageText::new()
                .input("x [mokly-")
                .fixed(fixed!("[mokly-catalogue/internal] ")),
            vec![
                input("x "),
                left_out(input("[mokly-")),
                left_out(MessagePart::Fixed(fixed!("[mokly-catalogue/internal] "))),
            ],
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
            vec![
                left_out(MessagePart::Fixed(fixed!("[mokly-static] "))),
                escaped("a", Escape::Json),
                left_out(escaped("[mokly-x] ", Escape::Json)),
                escaped("\"b\n", Escape::Json),
            ],
        ),
        (
            "a tag whose space an escape writes",
            MessageText::new().escaped_input("[mokly-x]\ty", Escape::Attribute),
            vec![
                left_out(escaped("[mokly-x]\t", Escape::Attribute)),
                escaped("y", Escape::Attribute),
            ],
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
