//! A block prints each line after its indent. A secret that a match finds
//! through the indent of a later line hides that indent, also when text that
//! does not print has the same text at the same place.

use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

use crate::redaction::{Message, Redactor};

#[test]
fn a_secret_through_the_indent_of_a_later_line_hides_the_indent() {
    let later = MessageText::new()
        .left_out(MessagePart::Input("  ".into()))
        .input("b");
    let message = Message::new().block(
        fixed!("  "),
        [Message::new().input("a"), Message::new().text(&later)],
    );
    let cases = [
        ("no secret", None, "  a\n  b\n"),
        (
            "a secret through the indent",
            Some("  b"),
            "  a\n[redacted]\n",
        ),
    ];
    for (case, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(secret);
        assert_eq!(redactor.redact(&message), expected, "{case}");
    }
}
