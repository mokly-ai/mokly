//! The text of a diagnostic or an error that another Mokly crate writes keeps
//! its fixed words when a short secret is redacted, and its line feeds follow
//! the layout of the line.

use mokly_model::fixed;
use mokly_model::message_text::MessageText;

use crate::redaction::{LineFeeds, Message, Redactor};

#[test]
fn short_secret_redacts_only_the_input_of_a_library_text() {
    let text = MessageText::new()
        .fixed(fixed!("prop "))
        .input("\"hero\"")
        .fixed(fixed!(" is not read by the body"));
    let redactor = Redactor::default().with_secret(Some("e"));
    assert_eq!(
        redactor.redact(&Message::new().text(&text)),
        "prop \"h[redacted]ro\" is not read by the body"
    );
}

#[test]
fn library_text_line_feeds_follow_the_layout() {
    let text = MessageText::new()
        .fixed(fixed!("Build failed:\n"))
        .input("one\ntwo");
    let cases = [
        (
            "keep",
            Message::new().text_with(&text, LineFeeds::Keep),
            "Build failed:\none\ntwo",
        ),
        (
            "escape",
            Message::new().text_with(&text, LineFeeds::Escape),
            "Build failed:\\u000aone\\u000atwo",
        ),
        (
            "default",
            Message::new().text(&text),
            "Build failed:\\u000aone\\u000atwo",
        ),
    ];
    for (case, message, expected) in cases {
        assert_eq!(Redactor::default().redact(&message), expected, "{case}");
    }
}
