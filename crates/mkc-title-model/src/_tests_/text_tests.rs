//! The answer cleanup and the fallback title, with literal answers and messages.

use crate::text::{answer_title, fallback_title};

#[test]
fn an_answer_becomes_its_first_line_with_text_as_plain_text() {
    for (answer, title) in [
        ("Fix the login page", "Fix the login page"),
        ("\"Fix the login page\"", "Fix the login page"),
        ("“Fix the login page”", "Fix the login page"),
        ("'Fix the login page'", "Fix the login page"),
        ("Title: Fix the login page", "Fix the login page"),
        ("title:Fix the login page", "Fix the login page"),
        ("**Title:** \"Fix the login page\"", "Fix the login page"),
        ("\"Title: Fix the login page\"", "Fix the login page"),
        ("# Fix the *login* page", "Fix the login page"),
        ("`fix_login_page`", "fix login page"),
        ("_Fix the login page_", "Fix the login page"),
        ("Fix the__login\tpage", "Fix the login page"),
        (
            "\n\n   Fix   the login page  \nAnd a second line",
            "Fix the login page",
        ),
        (
            "Title:\n\"\"\n***\nFix the login page",
            "Fix the login page",
        ),
        ("Don't break the build", "Don't break the build"),
        ("Titles of the login page", "Titles of the login page"),
    ] {
        assert_eq!(answer_title(answer).as_deref(), Some(title), "{answer:?}");
    }
}

#[test]
fn an_answer_without_text_has_no_title() {
    for answer in ["", " \n\t\r\n", "\"\"", "**\n#\n``", "Title:", "_ _"] {
        assert_eq!(answer_title(answer), None, "{answer:?}");
    }
}

#[test]
fn the_fallback_is_the_first_line_with_text_of_the_first_message() {
    for (message, title) in [
        ("  Fix the   login page\nwith details", "Fix the login page"),
        (
            "\n \r\n\tAdd a sign out link\r\nThen deploy",
            "Add a sign out link",
        ),
        (
            "# Keep *marks*, `code`, snake_case and \"quotes\"",
            "# Keep *marks*, `code`, snake_case and \"quotes\"",
        ),
        ("Title: keep the label", "Title: keep the label"),
        ("Fix\u{0}the\u{7}bug", "Fix\u{fffd}the\u{fffd}bug"),
    ] {
        assert_eq!(
            fallback_title(message).as_deref(),
            Some(title),
            "{message:?}"
        );
    }
    assert_eq!(fallback_title(" \n\t\r\n "), None);
}

#[test]
fn each_title_keeps_its_first_sixty_unicode_scalar_values() {
    for (text, title) in [
        (
            "Show a clear error on the login page when the password is wrong and keep the email",
            "Show a clear error on the login page when the password is wr",
        ),
        (
            "Ändere die Größe der Überschriften für alle Ansichten 🙂🙂 und füge Abstände hinzu",
            "Ändere die Größe der Überschriften für alle Ansichten 🙂🙂 und",
        ),
        (
            "Make the sign in page show one clear error message when the password is wrong",
            "Make the sign in page show one clear error message when the",
        ),
    ] {
        assert_eq!(
            answer_title(text).as_deref(),
            Some(title),
            "answer {text:?}"
        );
        assert_eq!(
            fallback_title(text).as_deref(),
            Some(title),
            "fallback {text:?}"
        );
    }
}
