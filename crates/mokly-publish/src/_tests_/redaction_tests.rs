//! Secret matcher diagnostics never expose the matched value, and matching
//! finds every literal and percent-encoded occurrence, also across text that a
//! match can leave out.

use std::ops::Range;

use super::{Secret, SecretMatcher};
use crate::jumps::Jump;

/// The occurrences of a text that does not hold the secret.
const NONE: [Range<usize>; 0] = [];

/// The occurrences of a secret in a text of input only, without jumps.
#[expect(
    clippy::single_range_in_vec_init,
    reason = "The input is a list of one byte range"
)]
fn occurrences(matcher: &SecretMatcher, text: &str) -> Vec<Range<usize>> {
    matcher.occurrences(text, &[], &[0..text.len()])
}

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
    assert_eq!(occurrences(&matcher, "aaa"), [0..2, 1..3]);
}

#[test]
#[expect(
    clippy::single_range_in_vec_init,
    reason = "Each expected value is a list of one byte range"
)]
fn literal_percent_and_percent_encoded_secret_forms_match() {
    let matcher = SecretMatcher::new("ab%zz");
    assert_eq!(occurrences(&matcher, "value ab%zz end"), [6..11]);
    assert_eq!(occurrences(&matcher, "value ab%25zz end"), [6..13]);
    assert_eq!(occurrences(&matcher, "value ab%zy end"), NONE);
    assert_eq!(occurrences(&matcher, "value ab%z end"), NONE);
}

#[test]
#[expect(
    clippy::single_range_in_vec_init,
    reason = "Each expected value is a list of one byte range"
)]
fn malformed_percent_secret_matches_literal_and_longest_escape_reading() {
    let matcher = SecretMatcher::new("abc%2Bdef");
    assert_eq!(occurrences(&matcher, "--token=abc%2Bdef"), [8..17]);
    assert_eq!(occurrences(&matcher, "--token=abc%252Bdef"), [8..19]);

    let mixed = SecretMatcher::new("a%b%41");
    assert_eq!(occurrences(&mixed, "a%25b%41"), [0..8]);

    let trailing = SecretMatcher::new("ab%");
    assert_eq!(occurrences(&trailing, "xab%"), [1..4]);
    assert_eq!(occurrences(&trailing, "ab%25"), [0..5]);
}

/// One secret, a text with the places where a match can leave text out, the
/// input of the text, and the occurrences.
struct AcrossCase {
    name: &'static str,
    secret: &'static str,
    text: &'static str,
    jumps: Vec<Jump>,
    input: Vec<Range<usize>>,
    occurrences: Vec<Range<usize>>,
}

#[test]
#[expect(
    clippy::single_range_in_vec_init,
    reason = "Each expected value is a list of one byte range"
)]
fn a_match_reads_or_leaves_out_the_text_of_each_jump() {
    let two_runs = || vec![Jump::Over(1..3), Jump::Over(3..5)];
    let spellings = || {
        vec![Jump::OneOf {
            first: 1..3,
            second: 3..5,
        }]
    };
    let cases = [
        AcrossCase {
            name: "a secret that reads one run and leaves the next run out",
            secret: "a--b",
            text: "a--++b",
            jumps: two_runs(),
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret that leaves one run out and reads the next run",
            secret: "a++b",
            text: "a--++b",
            jumps: two_runs(),
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret that leaves two runs out",
            secret: "ab",
            text: "a--++b",
            jumps: two_runs(),
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret that needs a part of a run",
            secret: "a-b",
            text: "a--++b",
            jumps: two_runs(),
            input: vec![0..6],
            occurrences: vec![],
        },
        AcrossCase {
            name: "a percent escape with a run between its digits",
            secret: "aK",
            text: "a%4--b",
            jumps: vec![Jump::Over(3..5)],
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret beside a run, which the match does not cover",
            secret: "b",
            text: "--b--",
            jumps: vec![Jump::Over(0..2), Jump::Over(3..5)],
            input: vec![0..5],
            occurrences: vec![2..3],
        },
        AcrossCase {
            name: "a secret with the first spelling",
            secret: "a--b",
            text: "a--++b",
            jumps: spellings(),
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret with the second spelling",
            secret: "a++b",
            text: "a--++b",
            jumps: spellings(),
            input: vec![0..6],
            occurrences: vec![0..6],
        },
        AcrossCase {
            name: "a secret with neither spelling",
            secret: "ab",
            text: "a--++b",
            jumps: spellings(),
            input: vec![0..6],
            occurrences: vec![],
        },
        AcrossCase {
            name: "a secret with both spellings",
            secret: "a--++b",
            text: "a--++b",
            jumps: spellings(),
            input: vec![0..6],
            occurrences: vec![],
        },
        AcrossCase {
            name: "a match that only leaves input out",
            secret: "ab",
            text: "a--b",
            jumps: vec![Jump::Over(1..3)],
            input: vec![1..3],
            occurrences: vec![],
        },
        AcrossCase {
            name: "a longer match that leaves out the input that a shorter match reads",
            secret: "a--",
            text: "a----",
            jumps: vec![Jump::Over(1..3)],
            input: vec![1..3],
            occurrences: vec![0..3],
        },
    ];
    for case in cases {
        let matcher = SecretMatcher::new(case.secret);
        assert_eq!(
            matcher.occurrences(case.text, &case.jumps, &case.input),
            case.occurrences,
            "{}",
            case.name
        );
    }
}
