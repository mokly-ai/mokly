//! Secret matcher diagnostics never expose the matched value, and matching
//! finds every literal and percent-encoded occurrence.

use std::ops::Range;

use super::{Secret, SecretMatcher};

/// The occurrences of a text that does not hold the secret.
const NONE: [Range<usize>; 0] = [];

#[test]
fn debug_does_not_expose_secret() {
    let secret = Secret::new("secret/a==");
    assert_eq!(format!("{secret:?}"), "Secret([redacted])");
    let matcher = SecretMatcher::new("secret/a==");
    assert_eq!(
        format!("{matcher:?}"),
        "SecretMatcher { secret: Secret([redacted]) }"
    );
}

#[test]
fn occurrences_include_every_overlapping_start() {
    let matcher = SecretMatcher::new("aa");
    assert_eq!(matcher.occurrences("aaa"), [0..2, 1..3]);
}

#[test]
#[expect(
    clippy::single_range_in_vec_init,
    reason = "Each expected value is a list of one byte range"
)]
fn literal_percent_and_percent_encoded_secret_forms_match() {
    let matcher = SecretMatcher::new("ab%zz");
    assert_eq!(matcher.occurrences("value ab%zz end"), [6..11]);
    assert_eq!(matcher.occurrences("value ab%25zz end"), [6..13]);
    assert_eq!(matcher.occurrences("value ab%zy end"), NONE);
    assert_eq!(matcher.occurrences("value ab%z end"), NONE);
}

#[test]
#[expect(
    clippy::single_range_in_vec_init,
    reason = "Each expected value is a list of one byte range"
)]
fn malformed_percent_secret_matches_literal_and_longest_escape_reading() {
    let matcher = SecretMatcher::new("abc%2Bdef");
    assert_eq!(matcher.occurrences("--token=abc%2Bdef"), [8..17]);
    assert_eq!(matcher.occurrences("--token=abc%252Bdef"), [8..19]);

    let mixed = SecretMatcher::new("a%b%41");
    assert_eq!(mixed.occurrences("a%25b%41"), [0..8]);

    let trailing = SecretMatcher::new("ab%");
    assert_eq!(trailing.occurrences("xab%"), [1..4]);
    assert_eq!(trailing.occurrences("ab%25"), [0..5]);
}
