//! The failure block hides a secret that spans the words that join the errors
//! of a combined failure, or the text that the block leaves out beside them.

use mokly_graph::error::GraphError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_platform::error;
use mokly_static::error::{Error, InternalError};
use mokly_static::frame_probe_error::FrameProbeFailure;

use crate::build::BuildError;
use crate::build_output::failure_diagnostics;
use crate::error_blocks::plain;
use crate::redaction::{Redactor, SafeText};

fn rendering(message: &str) -> BuildError {
    BuildError::Rendering {
        source: Box::new(GraphError::Runtime {
            source: RuntimeDiagnostic {
                code: RuntimeCode::Render,
                message: MessageText::new().input(message),
            },
        }),
        warnings: vec![],
    }
}

fn shutdown(primary: BuildError, shutdown: BuildError) -> BuildError {
    BuildError::Shutdown {
        primary: Box::new(primary),
        shutdown: Box::new(shutdown),
    }
}

fn cleanup(primary: BuildError, cleanup: Error) -> BuildError {
    BuildError::Cleanup {
        primary: Box::new(primary),
        cleanup: Box::new(cleanup),
        path: "/kept".into(),
    }
}

fn interrupted(source: BuildError) -> BuildError {
    BuildError::Interrupted {
        source: Box::new(source),
    }
}

fn output(source: Error) -> BuildError {
    BuildError::Static { source }
}

fn unexpected(path: &str) -> Error {
    Error::Unexpected { path: path.into() }
}

fn recovery(primary: Error, cleanup: Error, path: &str) -> Error {
    Error::Recovery {
        primary: Box::new(primary),
        cleanup: Box::new(cleanup),
        path: path.into(),
    }
}

pub(super) fn block(error: &BuildError, secret: Option<&str>) -> SafeText {
    failure_diagnostics(&plain(), error, &Redactor::default().with_secret(secret))
}

#[test]
fn a_secret_across_the_joining_words_of_a_failure_block_is_hidden() {
    let cases = [
        (
            "a secret across the joining words",
            shutdown(rendering("consumer to"), rendering("ken end")),
            "to; render shutdown failed: [mokly-cli/build] rendering failed: [mokly-graph/runtime] [mokly-model/runtime] ken",
            "[mokly/build-invalid] rendering failed: consumer [redacted] end\n",
        ),
        (
            "a secret across the words that the block prints",
            shutdown(rendering("consumer to"), rendering("ken end")),
            "to\nRender shutdown failed: rendering failed: ken",
            "[mokly/build-invalid] rendering failed: consumer [redacted] end\n",
        ),
        (
            "a secret that starts in the text of a cancelled failure",
            shutdown(interrupted(rendering("consumer to")), rendering("ken end")),
            "to; render shutdown failed: [mokly-cli/build] rendering failed: [mokly-graph/runtime] [mokly-model/runtime] ken",
            "[mokly/build-invalid] [redacted] end\n",
        ),
        (
            "a secret of Mokly's words only",
            shutdown(BuildError::Cancelled, BuildError::Viewer),
            "cancelled; render shutdown failed: [mokly-cli/build] Build",
            "[mokly/build-invalid] build cancelled\nRender shutdown failed: Build or reinstall the matching @mokly/viewer package.\n",
        ),
        (
            "a secret of Mokly's words only, after a cancelled static output",
            shutdown(output(Error::Cancelled), BuildError::Viewer),
            "cancelled; render shutdown failed: [mokly-cli/build] Build",
            "[mokly/build-invalid] build cancelled\nRender shutdown failed: Build or reinstall the matching @mokly/viewer package.\n",
        ),
    ];
    for (case, error, secret, expected) in cases {
        assert_eq!(block(&error, Some(secret)), expected, "{case}");
    }
}

/// Checks each kind of text that the block leaves out, changes, or adds, with
/// a digit in each value. Each secret is a part of the failure's text with a
/// digit in it. It starts and ends at an end of the text or beside a digit, or
/// one character further. A digit that the block prints without a secret
/// prints only when it is outside the secret.
#[test]
fn no_digit_of_a_secret_prints_in_a_combined_failure_block() {
    let failures = [
        shutdown(rendering("1"), rendering("2")),
        cleanup(rendering("1"), Error::Reserved { path: "2".into() }),
        cleanup(
            output(recovery(unexpected("1"), unexpected("2"), "3")),
            Error::Internal(InternalError::Rename {
                source: error::Error::DestinationExists { path: "4".into() },
            }),
        ),
        cleanup(
            output(Error::Installed {
                source: Box::new(unexpected("1")),
                path: "2".into(),
            }),
            recovery(unexpected("3"), unexpected("4"), "5"),
        ),
        shutdown(
            output(Error::Unowned {
                path: "1".into(),
                entries: vec!["entry".into()],
            }),
            output(Error::FrameProbe {
                route: "2".into(),
                reason: FrameProbeFailure::Reserved {
                    attribute: fixed!("data-mokly-frame-probe-link"),
                },
            }),
        ),
        shutdown(
            output(Error::ModuleReference {
                path: "1".into(),
                request: "2".into(),
            }),
            shutdown(BuildError::Viewer, interrupted(rendering("3"))),
        ),
        shutdown(
            shutdown(interrupted(rendering("1")), rendering("2")),
            cleanup(BuildError::Cancelled, unexpected("3")),
        ),
    ];
    for failure in &failures {
        check(failure);
    }
}

/// Check each secret of one failure.
pub(super) fn check(error: &BuildError) {
    let text = error.to_string();
    let digits = |text: &str| -> Vec<char> {
        let text = text.replace("\\u000a", "\n");
        text.chars().filter(char::is_ascii_digit).collect()
    };
    let shown = digits(block(error, None).as_str());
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
            let output = block(error, Some(secret));
            let expected: Vec<char> = shown
                .iter()
                .copied()
                .filter(|digit| !hidden.contains(digit))
                .collect();
            assert_eq!(
                digits(output.as_str()),
                expected,
                "secret {secret:?}, output {output:?}"
            );
        }
    }
}
