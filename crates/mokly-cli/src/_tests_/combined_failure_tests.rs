//! The cause chain hides a secret that spans the words that join the errors of
//! a combined failure.

use std::error::Error;

use mokly_cli::build::BuildError;
use mokly_cli::redaction::Redactor;
use mokly_compare::error;
use mokly_static::error::Error as StaticError;

use super::causes;
use super::tests::rendering;

fn shutdown(primary: BuildError, shutdown: BuildError) -> BuildError {
    BuildError::Shutdown {
        primary: Box::new(primary),
        shutdown: Box::new(shutdown),
    }
}

fn cleanup(primary: BuildError, output: &str) -> BuildError {
    BuildError::Cleanup {
        primary: Box::new(primary),
        cleanup: Box::new(reserved(output)),
        path: "/kept".into(),
    }
}

fn comparison(base_ref: &str, source: error::Error) -> BuildError {
    BuildError::Comparison {
        base_ref: base_ref.into(),
        source: Box::new(source),
        warnings: vec![],
    }
}

/// A failed fetch, whose text does not hold the text of its source.
fn fetch(object: &str) -> error::Error {
    fetch_after(object, mokly_git::error::Error::CheckoutTimeout)
}

fn fetch_after(object: &str, source: mokly_git::error::Error) -> error::Error {
    error::Error::Git {
        source: mokly_git::error::Error::FetchFailed {
            remote: "origin".into(),
            object: object.into(),
            source: Box::new(source),
        },
    }
}

/// A failure that prints a cause with a nested cause of its own beside its
/// text, before the joining words.
fn beside() -> BuildError {
    let conversion = mokly_git::error::Error::Conversion {
        path: "to".into(),
        source: Box::new(mokly_git::error::Error::CheckoutTimeout),
    };
    shutdown(
        comparison("main", fetch_after("one", conversion)),
        BuildError::Cancelled,
    )
}

fn unsupported(path: &str) -> error::Error {
    error::Error::LocalOutside { path: path.into() }
}

fn reserved(path: &str) -> StaticError {
    StaticError::Reserved { path: path.into() }
}

fn recovery(primary: &str, cleanup: &str, path: &str) -> BuildError {
    BuildError::Static {
        source: StaticError::Recovery {
            primary: Box::new(reserved(primary)),
            cleanup: Box::new(reserved(cleanup)),
            path: path.into(),
        },
    }
}

fn installed(source: &str, path: &str) -> BuildError {
    BuildError::Static {
        source: StaticError::Installed {
            source: Box::new(reserved(source)),
            path: path.into(),
        },
    }
}

#[test]
fn a_secret_across_the_joining_words_of_a_combined_failure_is_hidden() {
    let cases = [
        (
            "a secret that ends in the joining words",
            shutdown(rendering("consumer to"), BuildError::Cancelled),
            "to; render",
            "  Render shutdown failed\n  rendering failed\n  consumer [redacted]\n  build cancelled\n",
        ),
        (
            "a secret across the joining words",
            shutdown(rendering("consumer to"), BuildError::Cancelled),
            "to; render shutdown failed: [mokly-cli/build] build",
            "  Render shutdown failed\n  rendering failed\n  consumer [redacted] cancelled\n",
        ),
        (
            "a value that the two errors form without the joining words",
            shutdown(rendering("consumer to"), BuildError::Cancelled),
            "tobuild",
            "  Render shutdown failed\n  rendering failed\n  consumer to\n  build cancelled\n",
        ),
        (
            "a secret across the base ref and the nested failure",
            comparison("to", unsupported("ken")),
            "against \"to\" failed: [mokly-compare/dependencies] local",
            "  Comparison against base [redacted] package is outside the repository: \"ken\"\n",
        ),
        (
            "a secret across a cause that the text does not hold",
            cleanup(comparison("main", fetch("to")), "/out"),
            "base objects; output cleanup failed: [mokly-static] Output",
            "  Output cleanup failed; retained recovery path /kept\n  Comparison against base \"main\" failed\n  Git fetch origin failed; run `git fetch origin to` to recover the [redacted] is reserved at /out. Confirm no writer is active and inspect its backup before recovery.\n",
        ),
        (
            "a secret beside a cause that the text does not hold",
            cleanup(comparison("main", fetch("to")), "/out"),
            "to` to",
            "  Output cleanup failed; retained recovery path /kept\n  Comparison against base \"main\" failed\n  Git fetch origin failed; run `git fetch origin [redacted] recover the base objects\n  checkout filter reached its time limit\n  Output is reserved at /out. Confirm no writer is active and inspect its backup before recovery.\n",
        ),
        (
            "a secret across the cut text of a cause beside the text",
            beside(),
            "to: [mokly-git/checkout] checkout",
            "  Render shutdown failed\n  Comparison against base \"main\" failed\n  Git fetch origin failed; run `git fetch origin one` to recover the base objects\n  [redacted] filter reached its time limit\n  build cancelled\n",
        ),
        (
            "a secret across a cause beside the text that has cut text",
            beside(),
            "objects; render shutdown failed: [mokly-cli/build] build",
            "  Render shutdown failed\n  Comparison against base \"main\" failed\n  Git fetch origin failed; run `git fetch origin one` to recover the base [redacted] cancelled\n",
        ),
        (
            "a secret across the retained path",
            recovery("/one", "/two", "/kept"),
            "recovery.\nInspect retained recovery path /kept",
            "  Output recovery failed; retained recovery path [redacted]\n  Output is reserved at /one. Confirm no writer is active and inspect its backup before recovery.\n  Output is reserved at /two. Confirm no writer is active and inspect its backup before [redacted]\n",
        ),
        (
            "a secret across the words before a cleanup failure",
            installed("/one", "/kept"),
            "failed: [mokly-static] Output is reserved at /one",
            "  The new site is installed; cleanup failed; retained recovery path /kept\n  [redacted]. Confirm no writer is active and inspect its backup before recovery.\n",
        ),
    ];
    for (case, error, secret, lines) in cases {
        let redactor = Redactor::default().with_secret(Some(secret));
        assert_eq!(
            causes(&error, &redactor),
            format!("Diagnostic causes:\n{lines}"),
            "{case}"
        );
    }
}

/// Checks each kind of combined failure, alone and in another one, with a
/// digit in each value. Each secret is a part of the failure's text with a
/// digit in it. It starts and ends at an end of the text or beside a digit, or
/// one character further. A digit prints only when it is outside the secret.
#[test]
fn no_digit_of_a_secret_prints_for_every_combined_failure() {
    let failures = [
        shutdown(rendering("1"), rendering("2")),
        shutdown(rendering("1: "), rendering("\n2")),
        shutdown(rendering(""), rendering("2")),
        cleanup(rendering("1"), "2"),
        comparison("1", unsupported("2")),
        recovery("1", "2", "3"),
        installed("1", "2"),
        cleanup(shutdown(rendering("1"), rendering("2")), "3"),
        cleanup(comparison("1", fetch("2")), "3"),
        cleanup(recovery("1", "2", "3"), "4"),
        cleanup(shutdown(comparison("1", fetch("2")), rendering("3")), "4"),
        shutdown(
            rendering("1"),
            shutdown(comparison("2", unsupported("3")), rendering("4")),
        ),
    ];
    for failure in &failures {
        check(failure);
    }
}

/// Check each secret of one failure.
fn check(error: &(dyn Error + 'static)) {
    let text = error.to_string();
    let digits = |text: &str| -> Vec<char> { text.chars().filter(char::is_ascii_digit).collect() };
    let mut places = vec![0, text.len()];
    for (place, _) in text.match_indices(|character: char| character.is_ascii_digit()) {
        places.extend(place.saturating_sub(1)..=(place + 2).min(text.len()));
    }
    places.sort_unstable();
    places.dedup();
    for (index, start) in places.iter().enumerate() {
        for end in &places[index + 1..] {
            let secret = &text[*start..*end];
            let hidden = digits(secret);
            if hidden.is_empty() {
                continue;
            }
            let redactor = Redactor::default().with_secret(Some(secret));
            let output = causes(error, &redactor);
            let printed = digits(output.as_str());
            for digit in digits(&text) {
                assert_eq!(
                    printed.contains(&digit),
                    !hidden.contains(&digit),
                    "digit {digit}, secret {secret:?}, output {output:?}"
                );
            }
        }
    }
}
