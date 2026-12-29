//! Raw output restores carriage returns without doubling existing CRLF, and a
//! screen of full lines gets text without ANSI sequences.

use super::{lines, without_sequences};

#[test]
fn raw_lines_keep_plain_bytes_and_normalize_newlines_once() {
    assert_eq!(lines("a\nb\r\nc\r", false), "a\nb\r\nc\r");
    assert_eq!(lines("a\nb\r\nc\r", true), "a\r\nb\r\nc\r");
}

#[test]
fn a_screen_of_full_lines_gets_no_sequence_except_a_forced_colour() {
    let text = "\x1b[2J\x1b[H  \x1b[1;36m| url |\x1b[0m [mokly/x]\n";
    assert_eq!(without_sequences(text, false), "  | url | [mokly/x]\n");
    assert_eq!(
        without_sequences(text, true),
        "  \x1b[1;36m| url |\x1b[0m [mokly/x]\n"
    );
}
