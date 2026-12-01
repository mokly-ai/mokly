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
        let mut bytes = redactor.push(&raw.as_bytes()[..split], false).bytes;
        bytes.extend(redactor.push(&raw.as_bytes()[split..], false).bytes);
        bytes.extend(redactor.push(&[], true).bytes);
        assert_eq!(bytes, expected, "split {split}");
    }
    let mut redactor = Redactor::new(tokens);
    let mut bytes = Vec::new();
    for byte in raw.bytes() {
        bytes.extend(redactor.push(&[byte], false).bytes);
    }
    bytes.extend(redactor.push(&[], true).bytes);
    assert_eq!(bytes, expected);
}

#[test]
fn longest_token_wins_when_values_share_a_prefix() {
    let mut redactor = Redactor::new(["secret", "secret-long"]);
    let mut bytes = redactor.push(b"secret-longsecret", false).bytes;
    bytes.extend(redactor.push(&[], true).bytes);
    assert_eq!(bytes, b"[redacted][redacted]");
}

#[test]
fn redacts_unknown_formats_across_reads_and_preserves_near_matches() {
    let upload = "ab0123456789cdef".repeat(4);
    let raw = format!(
        "mkb_short mkb_{} https://ghs_aBc_1.eFg-2.hIj_3@github.com mkb_{upload}",
        "A".repeat(64)
    );
    let expected = format!(
        "mkb_short mkb_{} https://[redacted]@github.com [redacted]",
        "A".repeat(64)
    );
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    let mut actual = Vec::new();
    for byte in raw.bytes() {
        actual.extend(redactor.push(&[byte], false).bytes);
    }
    actual.extend(redactor.push(&[], true).bytes);
    assert_eq!(actual, expected.as_bytes());
}

#[test]
fn short_streams_and_non_utf8_bytes_are_retained_until_final_flush() {
    let mut redactor = Redactor::new(["installation-token", "upload-token"]);
    assert!(redactor.push(b"\xffhello", false).bytes.is_empty());
    assert_eq!(redactor.push(&[], true).bytes, b"\xffhello");
}

#[test]
fn truncation_keeps_classified_bytes_and_discards_a_held_value_prefix() {
    let mut redactor = Redactor::new(["arbitrary-installation-value", "other-upload-value"]);
    let mut bytes = redactor.push(b"safe output arbitrary-inst", false).bytes;
    bytes.extend(redactor.truncate().bytes);
    assert_eq!(bytes, b"safe output ");
}
