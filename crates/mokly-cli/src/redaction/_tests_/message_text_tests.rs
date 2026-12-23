//! The text of a diagnostic or an error that another Mokly crate writes keeps
//! its fixed words when a short secret is redacted, and its line feeds follow
//! the layout of the line. A secret that spans a fixed line feed and input
//! stays hidden when the line feed prints escaped. A secret in an escaped value
//! matches the raw value, and also the printed form of the value, and the
//! value prints in its form in each layout. A secret that spans text that does
//! not print matches, and so does a secret that this text splits. Only the
//! text that prints becomes the marker.

use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};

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

#[test]
fn each_escape_form_prints_on_the_terminal_after_the_match() {
    let cases = [
        ("debug", Escape::Debug, None, "a\\tb\\u{7f}c'd"),
        (
            "debug, secret with a tab",
            Escape::Debug,
            Some("a\tb"),
            "[redacted]\\u{7f}c'd",
        ),
        ("json value", Escape::JsonValue, None, "a\\tb\\u007fc'd"),
        ("attribute", Escape::Attribute, None, "a b\\u007fc'd"),
        (
            "attribute, secret with a tab",
            Escape::Attribute,
            Some("a\tb"),
            "[redacted]\\u007fc'd",
        ),
        (
            "debug, secret in the printed form",
            Escape::Debug,
            Some("a\\tb"),
            "[redacted]\\u{7f}c'd",
        ),
        (
            "debug, secret from inside an escape",
            Escape::Debug,
            Some("tb"),
            "a[redacted]\\u{7f}c'd",
        ),
        (
            "attribute, secret with the space that a tab prints as",
            Escape::Attribute,
            Some("a b"),
            "[redacted]\\u007fc'd",
        ),
    ];
    for (case, escape, secret, expected) in cases {
        let text = MessageText::new().escaped_input("a\tb\u{7f}c'd", escape);
        let redactor = Redactor::default().with_secret(secret);
        assert_eq!(
            redactor.redact(&Message::new().text(&text)),
            expected,
            "{case}"
        );
    }
}

#[test]
fn a_secret_that_spans_text_that_does_not_print_becomes_one_marker_where_it_prints() {
    let text = MessageText::new()
        .left_out(MessagePart::Fixed(fixed!("[mokly-x] ")))
        .fixed(fixed!("path "))
        .input("to")
        .left_out(MessagePart::Input("[mokly-y] ".into()))
        .input("\tken")
        .left_out(MessagePart::Input("[mokly-z] ".into()))
        .fixed(fixed!(" end"));
    let cases = [
        ("no secret", None, "path to\\u0009ken end"),
        (
            "a secret across the text",
            Some("to[mokly-y] \tken"),
            "path [redacted] end",
        ),
        (
            "a secret inside the text",
            Some("mokly-y"),
            "path to\\u0009ken end",
        ),
        (
            "a secret over fixed words only",
            Some("x] path"),
            "path to\\u0009ken end",
        ),
        (
            "a secret from the text into fixed words",
            Some("z]  en"),
            "path to\\u0009ken[redacted]d",
        ),
        (
            "a secret that the text splits",
            Some("to\tken"),
            "path [redacted] end",
        ),
        (
            "a secret that the text splits, into fixed words",
            Some("ken en"),
            "path to\\u0009[redacted]d",
        ),
    ];
    for (case, secret, expected) in cases {
        let redactor = Redactor::default().with_secret(secret);
        assert_eq!(
            redactor.redact(&Message::new().text(&text)),
            expected,
            "{case}"
        );
    }
}

#[test]
fn a_secret_in_its_printed_form_is_hidden_across_text_that_does_not_print() {
    let text = MessageText::new()
        .escaped_input("to ", Escape::Attribute)
        .left_out(MessagePart::Input(" ".into()))
        .escaped_input("ken\"x", Escape::Attribute);
    let redactor = Redactor::default().with_secret(Some("to ken&quot;"));
    assert_eq!(redactor.redact(&Message::new().text(&text)), "[redacted]x");
}
