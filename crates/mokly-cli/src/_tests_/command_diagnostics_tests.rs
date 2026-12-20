//! Diagnostic output preserves each source and a supplied JavaScript stack,
//! and hides a secret that a line break of a cause splits.

use mokly_cli::build::BuildError;
use mokly_cli::publication::error::Error;
use mokly_cli::redaction::Redactor;
use mokly_graph::error::GraphError;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use super::causes;

#[test]
fn the_cause_chain_keeps_javascript_frames_and_redacts_every_line() {
    let error = Error::Build {
        failure: Box::new(BuildError::Interrupted {
            source: Box::new(BuildError::Rendering {
                source: Box::new(GraphError::Runtime {
                    source: RuntimeDiagnostic {
                        code: RuntimeCode::Render,
                        message: MessageText::new().input(
                            "consumer private-token failed\n    at render (private-token.js:3:2)",
                        ),
                    },
                }),
                warnings: vec![],
            }),
        }),
    };
    let text = causes(&error, &Redactor::collect(&[], Some("private-token")));
    assert_eq!(
        text,
        "Diagnostic causes:\n  rendering failed\n  consumer [redacted] failed\n      at render ([redacted].js:3:2)\n"
    );
    assert!(!text.contains("Backtrace"));
}

#[test]
fn combined_failures_keep_each_original_cause_on_its_own_line() {
    let error = BuildError::Shutdown {
        primary: Box::new(BuildError::Cancelled),
        shutdown: Box::new(BuildError::Viewer),
    };
    let lines = "Diagnostic causes:\n  Render shutdown failed\n  build cancelled\n  Build or reinstall the matching @mokly/viewer package.\n";
    assert_eq!(causes(&error, &Redactor::default()), lines);
    let joins =
        Redactor::default().with_secrets(["failed\nbuild", "failed\n[mokly-cli/build] build"]);
    assert_eq!(
        causes(&error, &joins),
        lines,
        "values that only two causes without the indent between them form"
    );
}

#[test]
fn retained_recovery_path_hides_a_secret_with_a_control_character() {
    let error = BuildError::Cleanup {
        primary: Box::new(BuildError::Cancelled),
        cleanup: Box::new(mokly_static::error::Error::Cancelled),
        path: "/kept/to\tken".into(),
    };
    assert_eq!(
        causes(&error, &Redactor::collect(&[], Some("to\tken"))),
        "Diagnostic causes:\n  Output cleanup failed; retained recovery path /kept/[redacted]\n  build cancelled\n  build cancelled\n"
    );
}

/// A render failure whose cause has the text `message`.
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

#[test]
fn a_secret_that_holds_tag_text_is_hidden_in_a_cause() {
    let error = rendering("consumer to[mokly-x] \tken failed");
    assert_eq!(
        causes(&error, &Redactor::collect(&[], Some("to[mokly-x] \tken"))),
        "Diagnostic causes:\n  rendering failed\n  consumer [redacted] failed\n"
    );
}

#[test]
fn a_secret_across_a_line_break_of_a_cause_is_hidden() {
    let cases: [(&str, &str, &[&str], &str); 8] = [
        (
            "a secret across a line feed",
            "consumer to\nken failed",
            &["to\nken"],
            "  consumer [redacted] failed\n",
        ),
        (
            "a secret across a tag on a last line of its own",
            "consumer to\n[mokly-x] ",
            &["to\n[mokly-x]"],
            "  consumer [redacted]\n",
        ),
        (
            "a secret through the indent of a line",
            "consumer to\nken failed",
            &["to\n  ken"],
            "  consumer [redacted] failed\n",
        ),
        (
            "a secret at the start of a line",
            "consumer\ntoken failed",
            &["token"],
            "  consumer\n  [redacted] failed\n",
        ),
        (
            "a secret through the indent and a cut tag",
            "consumer to\n[mokly-x] ken failed",
            &["to\n  [mokly-x] ken"],
            "  consumer [redacted] failed\n",
        ),
        (
            "a secret across a carriage return and a line feed",
            "consumer to\r\nken failed",
            &["to\nken"],
            "  consumer [redacted] failed\n",
        ),
        (
            "a secret that starts in the indent",
            "consumer to\nken failed",
            &[" ken"],
            "  consumer to\n [redacted] failed\n",
        ),
        (
            "two secrets that overlap in the indent",
            "consumer to\nken failed",
            &["to\n  ", "  ken"],
            "  consumer [redacted] failed\n",
        ),
    ];
    for (case, message, secrets, lines) in cases {
        let redactor = Redactor::default().with_secrets(secrets.iter().copied());
        assert_eq!(
            causes(&rendering(message), &redactor),
            format!("Diagnostic causes:\n  rendering failed\n{lines}"),
            "{case}"
        );
    }
}
