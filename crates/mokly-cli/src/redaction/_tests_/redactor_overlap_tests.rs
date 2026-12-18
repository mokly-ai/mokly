//! The redactor follows the overlap rule for every small message and set of
//! secrets: it hides each match that reaches into input, writes one marker
//! for matches that overlap, and copies every other byte.

use std::ops::Range;

use mokly_model::fixed;
use mokly_model::fixed::Fixed;

use crate::redaction::Message;

use super::Redactor;

/// The most parts of one message.
const MAX_PARTS: usize = 3;

/// The most letters of one message, over all its parts.
const MAX_LETTERS: usize = 5;

/// An array of one `fixed!` value for each string literal.
macro_rules! fixed_texts {
    ($($text:literal),* $(,)?) => {
        [$(fixed!($text)),*]
    };
}

/// Every text over the letters `a` and `b` of zero to five letters, shortest
/// first. `Message::fixed` takes a `Fixed`, which only `fixed!` builds from a
/// string literal, so the table holds each text as a `fixed!` value. Input
/// parts and secrets take the same texts with `Fixed::as_str`.
const TEXTS: [Fixed; 63] = fixed_texts![
    "", "a", "b", "aa", "ab", "ba", "bb", "aaa", "aab", "aba", "abb", "baa", "bab", "bba", "bbb",
    "aaaa", "aaab", "aaba", "aabb", "abaa", "abab", "abba", "abbb", "baaa", "baab", "baba", "babb",
    "bbaa", "bbab", "bbba", "bbbb", "aaaaa", "aaaab", "aaaba", "aaabb", "aabaa", "aabab", "aabba",
    "aabbb", "abaaa", "abaab", "ababa", "ababb", "abbaa", "abbab", "abbba", "abbbb", "baaaa",
    "baaab", "baaba", "baabb", "babaa", "babab", "babba", "babbb", "bbaaa", "bbaab", "bbaba",
    "bbabb", "bbbaa", "bbbab", "bbbba", "bbbbb",
];

/// One part of a message under test. Unlike the debug print of a `Message`,
/// its debug print shows input, so a failure names the whole case.
#[derive(Clone, Copy, Debug)]
enum CasePart {
    /// A part that `Message::fixed` adds.
    Fixed(Fixed),
    /// A part that `Message::input` adds.
    Input(&'static str),
}

impl CasePart {
    /// Return the text of the part.
    fn text(self) -> &'static str {
        match self {
            Self::Fixed(text) => text.as_str(),
            Self::Input(text) => text,
        }
    }
}

/// Compares `Redactor::redact` with a brute-force reference of the overlap
/// rule. It checks every message of up to three parts over the letters `a`
/// and `b`, with up to five letters in total, the empty message included.
/// Each part is fixed or input, and a part can be empty. Each message runs
/// with every set of one or two secrets of one to three letters, so a match
/// can also span a whole input part between two fixed parts. The cases are
/// fixed, so each run checks the same cases. The letters `a` and `b` hold no
/// `%`, so the literal test
/// `percent_encoded_secret_across_a_part_edge_is_redacted_in_full` stays the
/// only check of the `%HH` form.
#[test]
fn overlap_rule_holds_for_every_small_message_and_secret_set() {
    let messages = small_messages();
    let secret_sets = small_secret_sets();
    assert_eq!(
        (messages.len(), secret_sets.len()),
        (9_595, 105),
        "the number of messages and of secret sets"
    );
    let redactors: Vec<Redactor> = secret_sets
        .iter()
        .map(|secrets| redactor_of(secrets))
        .collect();
    for parts in &messages {
        let message = message_of(parts);
        for (secrets, redactor) in secret_sets.iter().zip(&redactors) {
            assert_eq!(
                redactor.redact(&message),
                reference(parts, secrets),
                "parts {parts:?}, secrets {secrets:?}"
            );
        }
    }
}

/// The parts of every message of up to `MAX_PARTS` parts. Messages with
/// fewer parts come first, so the first failure names a short message.
fn small_messages() -> Vec<Vec<CasePart>> {
    (0..=MAX_PARTS).flat_map(messages_with_parts).collect()
}

/// The parts of every message of `count` parts with up to `MAX_LETTERS`
/// letters in total.
fn messages_with_parts(count: usize) -> Vec<Vec<CasePart>> {
    if count == 0 {
        return vec![Vec::new()];
    }
    let mut messages = Vec::new();
    for parts in messages_with_parts(count - 1) {
        let letters: usize = parts.iter().map(|part| part.text().len()).sum();
        for text in TEXTS
            .into_iter()
            .filter(|text| letters + text.as_str().len() <= MAX_LETTERS)
        {
            for part in [CasePart::Fixed(text), CasePart::Input(text.as_str())] {
                messages.push([parts.as_slice(), &[part]].concat());
            }
        }
    }
    messages
}

/// Every set of one or two secrets of one to three letters.
fn small_secret_sets() -> Vec<Vec<&'static str>> {
    let secrets: Vec<&'static str> = TEXTS
        .iter()
        .map(Fixed::as_str)
        .filter(|text| (1..=3).contains(&text.len()))
        .collect();
    let mut sets = Vec::new();
    for (index, &first) in secrets.iter().enumerate() {
        sets.push(vec![first]);
        for &second in &secrets[index + 1..] {
            sets.push(vec![first, second]);
        }
    }
    sets
}

/// The message with the given parts.
fn message_of(parts: &[CasePart]) -> Message {
    parts
        .iter()
        .fold(Message::new(), |message, part| match *part {
            CasePart::Fixed(text) => message.fixed(text),
            CasePart::Input(text) => message.input(text),
        })
}

/// A redactor that holds the given secrets.
fn redactor_of(secrets: &[&str]) -> Redactor {
    secrets
        .iter()
        .fold(Redactor::default(), |redactor, secret| {
            redactor.with_secret(Some(secret))
        })
}

/// The brute-force reference of the overlap rule, built without the code
/// under test. It checks each start of the joined text for each secret, and
/// hides an occurrence when one of its bytes comes from an input part, so an
/// empty input part hides nothing. Hidden occurrences that share a byte
/// become one marker, hidden occurrences that only touch keep a marker each,
/// and every other byte is copied.
fn reference(parts: &[CasePart], secrets: &[&str]) -> String {
    let text: String = parts.iter().map(|part| part.text()).collect();
    let input: Vec<bool> = parts
        .iter()
        .flat_map(|part| {
            part.text()
                .bytes()
                .map(move |_| matches!(part, CasePart::Input(_)))
        })
        .collect();
    let mut hidden = Vec::new();
    for secret in secrets {
        for start in 0..text.len() {
            let occurrence = start..start + secret.len();
            if text.get(occurrence.clone()) == Some(*secret)
                && input[occurrence.clone()].contains(&true)
            {
                hidden.push(occurrence);
            }
        }
    }
    with_markers(&text, &join_sharing(hidden))
}

/// Join two ranges that share a byte into one range, again and again, until
/// no two ranges share a byte. Ranges that only touch share no byte, so they
/// stay apart.
fn join_sharing(mut ranges: Vec<Range<usize>>) -> Vec<Range<usize>> {
    while let Some((first, second)) = sharing_pair(&ranges) {
        let other = ranges.swap_remove(second);
        let range = &mut ranges[first];
        *range = range.start.min(other.start)..range.end.max(other.end);
    }
    ranges
}

/// Return the indexes of two ranges that share a byte, when there are any.
/// The first index is the lower one.
fn sharing_pair(ranges: &[Range<usize>]) -> Option<(usize, usize)> {
    (0..ranges.len())
        .flat_map(|first| (first + 1..ranges.len()).map(move |second| (first, second)))
        .find(|&(first, second)| {
            ranges[first]
                .clone()
                .any(|byte| ranges[second].contains(&byte))
        })
}

/// Copy each byte of the text that no range holds, and write one marker at
/// the first byte of each range. No two ranges share a byte.
fn with_markers(text: &str, ranges: &[Range<usize>]) -> String {
    let mut output = String::new();
    for (position, letter) in text.char_indices() {
        match ranges.iter().find(|range| range.contains(&position)) {
            None => output.push(letter),
            Some(range) if range.start == position => output.push_str("[redacted]"),
            Some(_) => {}
        }
    }
    output
}
