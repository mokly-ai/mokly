//! A cause with typed parts stays on one line when a value holds a line feed,
//! a JavaScript stack keeps its lines, and a secret in either is hidden.

use std::path::Path;

use mokly_cli::build::BuildError;
use mokly_cli::publication::error;
use mokly_cli::redaction::Redactor;
use mokly_graph::error::GraphError;
use mokly_model::escaped_input::Escape;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::output::upload_fields::ConfigPath;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_static::error::Error;

use super::causes;

#[test]
fn a_line_feed_in_a_path_stays_in_its_cause_and_a_secret_across_it_is_hidden() {
    let file = Path::new("/repo/first\nsecond.json");
    let source = ConfigPath::new(file, Path::new("/repo")).unwrap_err();
    let failure = error::Error::Build {
        failure: Box::new(BuildError::Static {
            source: Error::UploadField { source },
        }),
    };
    for (secret, path) in [
        (None, "first\\u000asecond.json"),
        (Some("rst\nsec"), "fi[redacted]ond.json"),
        (Some("rst\\u000asec"), "fi[redacted]ond.json"),
    ] {
        assert_eq!(
            causes(&failure, &Redactor::default().with_secret(secret)),
            format!(
                "Diagnostic causes:\n  The configuration path has a control character: {path}. Rename that file or folder, then publish again.\n"
            )
        );
    }
}

/// The causes of a render attempt with these failures.
fn attempt(failures: Vec<GraphError>, secret: Option<&str>) -> String {
    let failure = BuildError::Rendering {
        source: Box::new(GraphError::Attempt {
            failures,
            warnings: Vec::new(),
        }),
        warnings: Vec::new(),
    };
    causes(&failure, &Redactor::default().with_secret(secret)).to_string()
}

fn runtime(message: MessageText) -> GraphError {
    GraphError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Render,
            message,
        },
    }
}

#[test]
fn an_attempt_keeps_each_value_on_one_line_and_the_lines_of_a_stack() {
    let failures = || {
        vec![
            GraphError::InputsChanged {
                path: "specs/first\nsecond:".into(),
            },
            runtime(
                MessageText::from(fixed!("component "))
                    .input("a\nb")
                    .fixed(fixed!(" failed: "))
                    .input_lines("no view\n    at view (view.js:3:2)"),
            ),
        ]
    };
    for (secret, lines) in [
        (
            None,
            "  input changed: specs/first\\u000asecond:\n  component a\\u000ab failed: no view\n",
        ),
        (
            Some("second:\n[mokly-graph/runtime] [mokly-model/runtime] component a\nb"),
            "  input changed: specs/first\\u000a[redacted] failed: no view\n",
        ),
    ] {
        assert_eq!(
            attempt(failures(), secret),
            format!("Diagnostic causes:\n  rendering failed\n{lines}      at view (view.js:3:2)\n")
        );
    }
}

#[test]
fn a_secret_across_a_cut_tag_of_an_escaped_value_is_hidden_in_both_spellings() {
    for secret in ["to[mokly-\nx] ken", "to[mokly-\\nx] ken"] {
        let value = MessageText::from(fixed!("path \""))
            .escaped_input("to[mokly-\nx] ken", Escape::Json)
            .fixed(fixed!("\" failed"));
        assert_eq!(
            attempt(vec![runtime(value)], Some(secret)),
            "Diagnostic causes:\n  rendering failed\n  path \"[redacted]\" failed\n"
        );
    }
}
