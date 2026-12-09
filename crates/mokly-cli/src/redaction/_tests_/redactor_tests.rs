//! The redactor hides each secret that reaches into input and keeps Mokly's
//! fixed and computed text. Large diagnostic chunks retain exact redaction,
//! Unicode, and control escaping.

use mokly_model::fixed;

use crate::redaction::Message;

use super::Redactor;

/// A redactor that holds the given secrets.
fn redactor(secrets: &[&str]) -> Redactor {
    secrets
        .iter()
        .fold(Redactor::default(), |redactor, secret| {
            redactor.with_secret(Some(secret))
        })
}

#[test]
fn long_diagnostics_keep_unicode_secrets_and_control_rules() {
    let prefix = "λ😀".repeat(16_384);
    let redactor = Redactor::collect(&[], Some("private/token"));
    assert_eq!(redactor.redact(&Message::new().input(&prefix)), prefix);
    let source = format!("{prefix} private/token private%2Ftoken\n\u{1b}\t");
    assert_eq!(
        redactor.redact(&Message::new().input(&source)),
        format!("{prefix} [redacted] [redacted]\\u000a\\u001b\\u0009")
    );
    assert_eq!(
        redactor.redact(&Message::new().input_lines(&source)),
        format!("{prefix} [redacted] [redacted]\n\\u001b\\u0009")
    );
}

#[test]
fn malformed_argument_and_environment_tokens_are_redacted() {
    let arguments = vec!["mokly".to_owned(), "--token=abc%2Bdef".to_owned()];
    let redactor = Redactor::collect(&arguments, Some("ab%zz"));
    assert_eq!(
        redactor.redact(&Message::new().input("diagnostic ab%zz and abc%2Bdef")),
        "diagnostic [redacted] and [redacted]"
    );
}

#[test]
fn connect_redacts_argument_environment_and_link_credentials() {
    let arguments = [
        "mokly",
        "connect",
        "--code",
        "separate-code",
        "--code=assigned-code",
    ]
    .map(str::to_owned);
    let redactor = Redactor::collect(&arguments, None)
        .with_secret(Some("environment-code"))
        .with_secret(Some("link+token="));
    assert_eq!(
        redactor.redact(
            &Message::new().input("separate-code assigned-code environment-code link%2Btoken%3d\t")
        ),
        "[redacted] [redacted] [redacted] [redacted]\\u0009"
    );
}

#[test]
fn one_letter_and_digit_secrets_leave_fixed_and_computed_text_unchanged() {
    let message = Message::new()
        .fixed(fixed!("The host refused the exchange with status "))
        .computed(403_u16)
        .fixed(fixed!("."));
    assert_eq!(
        redactor(&["e", "0"]).redact(&message),
        "The host refused the exchange with status 403."
    );
}

#[test]
fn secret_inside_input_is_redacted_while_fixed_words_stay() {
    let message = Message::new()
        .fixed(fixed!("linked: "))
        .input("https://example.dev");
    assert_eq!(
        redactor(&["e"]).redact(&message),
        "linked: https://[redacted]xampl[redacted].d[redacted]v"
    );
}

#[test]
fn secret_across_a_part_edge_is_redacted_in_full() {
    let cases = [
        (
            "fixed into input",
            Message::new().fixed(fixed!("the tick")).input("cat"),
            "the tic[redacted]at",
        ),
        (
            "input into fixed",
            Message::new().input("tick").fixed(fixed!("cat here")),
            "tic[redacted]at here",
        ),
    ];
    let redactor = redactor(&["kc", "e"]);
    for (case, message, expected) in cases {
        assert_eq!(redactor.redact(&message), expected, "{case}");
    }
}

#[test]
fn matches_that_reach_no_input_text_leave_the_fixed_text_unchanged() {
    let cases: [(&str, &[&str], Message, &str); 2] = [
        (
            "a match over an empty input",
            &["kc"],
            Message::new()
                .fixed(fixed!("the tick"))
                .input("")
                .fixed(fixed!("cat")),
            "the tickcat",
        ),
        (
            "matches that end where input starts and start where it ends",
            &["ck", "da"],
            Message::new()
                .fixed(fixed!("pick"))
                .input("up")
                .fixed(fixed!("date")),
            "pickupdate",
        ),
    ];
    for (case, secrets, message, expected) in cases {
        assert_eq!(redactor(secrets).redact(&message), expected, "{case}");
    }
}

#[test]
fn short_secret_never_changes_the_marker_of_another_secret() {
    let message = Message::new().input("token-value; key");
    assert_eq!(
        redactor(&["token-value", "e"]).redact(&message),
        "[redacted]; k[redacted]y"
    );
}

#[test]
fn overlapping_occurrences_become_one_marker_and_touching_ones_stay_two() {
    let cases: [(&str, &[&str], &str, &str); 4] = [
        ("a secret over itself", &["aa"], "aaa", "[redacted]"),
        (
            "two secrets over each other",
            &["abc", "bcd"],
            "abcd",
            "[redacted]",
        ),
        (
            "a secret next to itself",
            &["ab"],
            "abab",
            "[redacted][redacted]",
        ),
        (
            "two secrets next to each other",
            &["ab", "cd"],
            "abcd",
            "[redacted][redacted]",
        ),
    ];
    for (case, secrets, input, expected) in cases {
        let message = Message::new().input(input);
        assert_eq!(redactor(secrets).redact(&message), expected, "{case}");
    }
}

#[test]
fn input_escapes_controls_and_fixed_text_keeps_line_feeds_and_ansi() {
    let cases = [
        (
            "input",
            Message::new().input("a\nb\tc\u{1b}[0m\u{9b}"),
            "a\\u000ab\\u0009c\\u001b[0m\\u009b",
        ),
        (
            "input lines",
            Message::new().input_lines("a\nb\tc"),
            "a\nb\\u0009c",
        ),
        (
            "fixed",
            Message::new().fixed(fixed!("\u{1b}[31mred\u{1b}[0m\n")),
            "\u{1b}[31mred\u{1b}[0m\n",
        ),
        (
            "mixed",
            Message::new()
                .fixed(fixed!("\u{1b}[1m"))
                .input("x\ny")
                .fixed(fixed!("\n")),
            "\u{1b}[1mx\\u000ay\n",
        ),
    ];
    for (case, message, expected) in cases {
        assert_eq!(Redactor::default().redact(&message), expected, "{case}");
    }
}

#[test]
fn percent_encoded_secret_across_a_part_edge_is_redacted_in_full() {
    let message = Message::new().fixed(fixed!("the path a%2")).input("Fb/c");
    assert_eq!(
        redactor(&["a/b", "e"]).redact(&message),
        "the path [redacted]/c"
    );
}
