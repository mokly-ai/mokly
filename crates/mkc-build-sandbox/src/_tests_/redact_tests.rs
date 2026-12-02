//! Every token split point and adjacent or overlapping token forms.

use crate::redact::Redactor;

#[test]
fn redacts_both_tokens_at_every_event_boundary_and_the_end() {
    let tokens = [
        "ghs_installation0123456789",
        "mkb_uploadSecret01234567890123456789",
    ];
    let raw = format!("first {} middle {} {}", tokens[0], tokens[1], tokens[0]);
    let expected = b"first [redacted] middle [redacted] [redacted]";
    for split in 0..=raw.len() {
        let mut redactor = Redactor::new(tokens);
        let mut bytes = redactor.push(&raw.as_bytes()[..split], false);
        bytes.extend(redactor.push(&raw.as_bytes()[split..], false));
        bytes.extend(redactor.push(&[], true));
        assert_eq!(bytes, expected, "split {split}");
    }
    let mut redactor = Redactor::new(tokens);
    let mut bytes = Vec::new();
    for byte in raw.bytes() {
        bytes.extend(redactor.push(&[byte], false));
    }
    bytes.extend(redactor.push(&[], true));
    assert_eq!(bytes, expected);
}

#[test]
fn longest_token_wins_when_values_share_a_prefix() {
    let mut redactor = Redactor::new(["secret", "secret-long"]);
    let mut bytes = redactor.push(b"secret-longsecret", false);
    bytes.extend(redactor.push(&[], true));
    assert_eq!(bytes, b"[redacted][redacted]");

    let mut redactor = Redactor::new(["secret", "secret-long"]);
    assert_eq!(redactor.push(b"secret", false), b"");
    assert_eq!(redactor.push(b"-long\n", false), b"[redacted]\n");
}

#[test]
fn short_streams_and_non_utf8_bytes_are_released_immediately() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert_eq!(redactor.push(b"\xffhello", false), b"\xffhello");
    assert_eq!(redactor.push(&[], true), b"");
}

#[test]
fn line_ending_in_a_newline_is_released_immediately() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert_eq!(redactor.push(b"complete line\n", false), b"complete line\n");
}

#[test]
fn line_ending_in_a_carriage_return_is_released_immediately() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert_eq!(redactor.push(b"progress\r", false), b"progress\r");
}

#[test]
fn longest_possible_token_start_is_held_until_it_completes() {
    let mut redactor = Redactor::new(["upload-token", "load-secret"]);
    assert_eq!(redactor.push(b"before uploa", false), b"before ");
    assert_eq!(redactor.push(b"d-token after", false), b"[redacted] after");
}

#[test]
fn held_token_start_is_released_when_the_next_bytes_break_it() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert_eq!(redactor.push(b"before uploa", false), b"before ");
    assert_eq!(redactor.push(b"ding\n", false), b"uploading\n");
}

#[test]
fn unfinished_token_start_is_released_at_stream_end() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert_eq!(redactor.push(b"before uploa", false), b"before ");
    assert_eq!(redactor.push(&[], true), b"uploa");
}
