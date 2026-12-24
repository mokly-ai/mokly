//! The cause chain hides a secret that spans the text that the chain cuts, also
//! when a cause prints no line.

use std::error;
use std::fmt;

use mokly_cli::redaction::Redactor;

use super::causes;

/// A cause with the text `text` and a nested cause.
#[derive(Debug)]
struct Cause {
    text: String,
    source: Option<Box<Cause>>,
}

impl fmt::Display for Cause {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str(&self.text)
    }
}

impl error::Error for Cause {
    fn source(&self) -> Option<&(dyn error::Error + 'static)> {
        self.source
            .as_deref()
            .map(|source| source as &(dyn error::Error + 'static))
    }
}

/// A chain of causes from the own text of each cause, the outer cause first.
/// The text of a cause is its own text, then the text of its nested cause.
fn chain<T: AsRef<str>>(own: &[T]) -> Cause {
    let source = (own.len() > 1).then(|| Box::new(chain(&own[1..])));
    let nested = source.as_ref().map_or("", |source| source.text.as_str());
    Cause {
        text: format!("{}{nested}", own[0].as_ref()),
        source,
    }
}

#[test]
fn a_cause_that_prints_no_line_keeps_its_text_for_the_match() {
    let cases: [(&str, &[&str], &str, &str); 3] = [
        (
            "a cause in the middle",
            &["load failed: ", ": ", "to"],
            "failed: : to",
            "  load [redacted]\n",
        ),
        (
            "a value that the text does not hold",
            &["load failed: ", ": ", "to"],
            "failed: to",
            "  load failed\n  to\n",
        ),
        (
            "the first cause",
            &[": ", "consumer to"],
            ": consumer",
            "  [redacted] to\n",
        ),
    ];
    for (case, own, secret, lines) in cases {
        let redactor = Redactor::default().with_secret(Some(secret));
        assert_eq!(
            causes(&chain(own), &redactor),
            format!("Diagnostic causes:\n{lines}"),
            "{case}"
        );
    }
}

/// Checks every chain of one to three causes. The own text of a cause is an
/// optional tag, an optional letter of its own, and an optional separator.
/// Each secret is a part of the text of the outer cause that starts at the
/// start of the text or at a letter, and ends after a letter or at the end of
/// the text. A letter prints only when it is outside the secret.
#[test]
fn no_letter_of_a_secret_prints_for_every_small_chain() {
    let chains: Vec<Vec<String>> = (1..=3).flat_map(small_chains).collect();
    assert_eq!(chains.len(), 584, "the number of chains");
    for own in chains {
        let cause = chain(&own);
        let text = cause.text.as_str();
        let places: Vec<usize> = text
            .match_indices(char::is_uppercase)
            .map(|(place, _)| place)
            .collect();
        let starts = [0].into_iter().chain(places.iter().copied());
        for start in starts {
            let ends = places.iter().map(|place| place + 1).chain([text.len()]);
            for end in ends.filter(|end| *end > start) {
                let secret = &text[start..end];
                if !secret.contains(char::is_uppercase) {
                    continue;
                }
                let redactor = Redactor::default().with_secret(Some(secret));
                let output = causes(&cause, &redactor);
                let lines = output.as_str().trim_start_matches("Diagnostic causes:");
                let outside = [&text[..start], &text[end..]].concat();
                assert_eq!(
                    lines.matches(char::is_uppercase).collect::<String>(),
                    outside.matches(char::is_uppercase).collect::<String>(),
                    "own texts {own:?}, secret {secret:?}, lines {lines:?}"
                );
            }
        }
    }
}

/// The own texts of the causes of every chain of `count` causes.
fn small_chains(count: usize) -> Vec<Vec<String>> {
    if count == 0 {
        return vec![Vec::new()];
    }
    let letter = ["X", "Y", "Z"][count - 1];
    let mut chains = Vec::new();
    for chain in small_chains(count - 1) {
        for tag in ["", "[mokly-x] "] {
            for detail in ["", letter] {
                for separator in ["", ": "] {
                    let own = format!("{tag}{detail}{separator}");
                    chains.push([chain.as_slice(), &[own]].concat());
                }
            }
        }
    }
    chains
}
