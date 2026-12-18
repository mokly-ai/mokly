//! The text of a diagnostic or an error that another Mokly crate writes keeps
//! its fixed words when a short secret is redacted, and its line feeds follow
//! the layout of the line. A secret that spans a fixed line feed and input
//! stays hidden when the line feed prints escaped. A secret in an escaped value
//! matches the raw value, and the value prints in its form in each layout.

use mokly_model::escaped_input::Escape;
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
            None,
            "Build failed:\none\ntwo",
        ),
        (
            "escape",
            Message::new().text_with(&text, LineFeeds::Escape),
            None,
            "Build failed:\\u000aone\\u000atwo",
        ),
        (
            "default",
            Message::new().text(&text),
            None,
            "Build failed:\\u000aone\\u000atwo",
        ),
        (
            "escape, secret across the fixed line feed",
            Message::new().text(&text),
            Some("\none"),
            "Build failed:[redacted]\\u000atwo",
        ),
    ];
    for (case, message, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(secret);
        assert_eq!(redactor.redact(&message), expected, "{case}");
    }
}

#[test]
fn escaped_value_matches_the_raw_value_and_prints_in_its_form_in_each_layout() {
    let text = MessageText::new()
        .fixed(fixed!("path \""))
        .escaped_input("a\"b\nto\tken", Escape::Json)
        .fixed(fixed!("\""));
    let cases = [
        ("keep", LineFeeds::Keep, None, "path \"a\\\"b\\nto\\tken\""),
        (
            "escape",
            LineFeeds::Escape,
            None,
            "path \"a\\\"b\\nto\\tken\"",
        ),
        (
            "keep, secret with a tab",
            LineFeeds::Keep,
            Some("to\tken"),
            "path \"a\\\"b\\n[redacted]\"",
        ),
        (
            "escape, secret across a line feed",
            LineFeeds::Escape,
            Some("b\nto"),
            "path \"a\\\"[redacted]\\tken\"",
        ),
    ];
    for (case, feeds, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(secret);
        let message = Message::new().text_with(&text, feeds);
        assert_eq!(redactor.redact(&message), expected, "{case}");
    }
}
