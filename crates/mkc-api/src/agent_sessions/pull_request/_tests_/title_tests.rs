//! The pull request title from the branch's first session.

use super::pull_request_title;

#[test]
fn the_session_title_comes_first_and_else_the_first_line_of_text_of_the_message() {
    let cases = [
        (
            "a title wins over the message",
            Some("  Adjust the header \n"),
            Some("Change the footer"),
            Some("Adjust the header"),
        ),
        (
            "a blank title counts as none",
            Some(" \t "),
            Some("Change the footer"),
            Some("Change the footer"),
        ),
        (
            "the first line with text, trimmed",
            None,
            Some("\r\n   \n  Fix the menu  \r\nThen the footer"),
            Some("Fix the menu"),
        ),
        ("neither has text", None, Some(" \n\t\n"), None),
        ("no first message", None, None, None),
    ];
    for (case, title, message, expected) in cases {
        assert_eq!(
            pull_request_title(title, message).as_deref(),
            expected,
            "{case}"
        );
    }
}

#[test]
fn the_title_is_cut_to_256_characters_on_a_character_boundary() {
    let message = format!("{}{}", "é".repeat(255), "日本");

    let title = pull_request_title(None, Some(&message));

    assert_eq!(title, Some(format!("{}日", "é".repeat(255))));
}
