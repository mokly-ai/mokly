//! A cause with typed parts stays on one line when a value holds a line feed,
//! and a JavaScript stack keeps its lines.

use std::path::Path;

use mokly_cli::build::BuildError;
use mokly_cli::publication::error;
use mokly_cli::redaction::Redactor;
use mokly_graph::error::GraphError;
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
    ] {
        assert_eq!(
            causes(&failure, &Redactor::default().with_secret(secret)),
            format!(
                "Diagnostic causes:\n  The configuration path has a control character: {path}. Rename that file or folder, then publish again.\n"
            )
        );
    }
}

#[test]
fn an_attempt_keeps_the_lines_of_a_stack_and_one_line_for_each_other_cause() {
    let runtime = GraphError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Render,
            message: MessageText::new().input("render failed\n    at view (view.js:3:2)"),
        },
    };
    let changed = GraphError::InputsChanged {
        path: "specs/first\nsecond.css".into(),
    };
    let failure = BuildError::Rendering {
        source: Box::new(GraphError::Attempt {
            failures: vec![changed, runtime],
            warnings: Vec::new(),
        }),
        warnings: Vec::new(),
    };
    assert_eq!(
        causes(&failure, &Redactor::default()),
        "Diagnostic causes:\n  rendering failed\n  input changed: specs/first\\u000asecond.css\n  render failed\n      at view (view.js:3:2)\n"
    );
    let secret = Redactor::default().with_secret(Some(
        "second.css\n[mokly-graph/runtime] [mokly-model/runtime] render",
    ));
    assert_eq!(
        causes(&failure, &secret),
        "Diagnostic causes:\n  rendering failed\n  input changed: specs/first\\u000a[redacted] failed\n      at view (view.js:3:2)\n"
    );
}
