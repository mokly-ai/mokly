//! Diagnostic output preserves each source and a supplied JavaScript stack,
//! and hides a secret that a line break of a cause splits.

use std::collections::BTreeMap;

use mokly_catalogue::error::CatalogueError;
use mokly_cli::build::BuildError;
use mokly_cli::publication::error::Error;
use mokly_cli::redaction::Redactor;
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_sidecar::error::{self as sidecar, RequestCode};

use super::causes;

#[test]
fn the_cause_chain_keeps_javascript_frames_and_redacts_every_line() {
    let rejected = sidecar::Error::Remote {
        code: sidecar::RemoteCode::Request(RequestCode::RenderFailed),
        message: "consumer private-token failed\n    at render (private-token.js:3:2)".into(),
        lookups: None,
        changed_layouts: BTreeMap::new(),
        repository_loads: BTreeMap::new(),
    };
    let error = Error::Build {
        failure: Box::new(BuildError::Interrupted {
            source: Box::new(BuildError::Rendering {
                source: Box::new(GraphError::Runtime {
                    source: rejected.diagnostic().unwrap(),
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
pub(super) fn rendering(message: &str) -> BuildError {
    BuildError::Rendering {
        source: Box::new(GraphError::Runtime {
            source: RuntimeDiagnostic {
                code: RuntimeCode::Render,
                message: MessageText::new().input_lines(message),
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
    let cases: [(&str, &str, &[&str], &str); 10] = [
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
        (
            "a secret that skips a carriage return and holds a cut tag",
            "consumer to\r\n[mokly-x] ken failed",
            &["to\n[mokly-x] ken"],
            "  consumer [redacted] failed\n",
        ),
        (
            "a secret that holds the first of two cut tags",
            "consumer to[mokly-x] ken\n[mokly-y] end failed",
            &["to[mokly-x] ken\nend"],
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

#[test]
fn a_secret_across_the_cut_text_before_a_nested_cause_is_hidden() {
    let cases = [
        (
            "a secret across the separator",
            rendering("consumer to"),
            "failed: consumer",
            "  rendering [redacted] to\n",
        ),
        (
            "a secret through the printed break",
            rendering("consumer to"),
            "failed\n  consumer",
            "  rendering [redacted] to\n",
        ),
        (
            "a value that only the two causes without the separator form",
            rendering("consumer to"),
            "failedconsumer",
            "  rendering failed\n  consumer to\n",
        ),
        (
            "a value that holds the separator and the printed break",
            rendering("consumer to"),
            "failed: \n  consumer",
            "  rendering failed\n  consumer to\n",
        ),
        (
            "a secret that ends in the separator",
            rendering("consumer to"),
            "failed:",
            "  rendering [redacted]\n  consumer to\n",
        ),
        (
            "a secret across the separator and the tags of the nested cause",
            rendering("consumer to"),
            "failed: [mokly-graph/runtime] [mokly-model/runtime] consumer",
            "  rendering [redacted] to\n",
        ),
        (
            "a value that a cause and another failure form",
            BuildError::Shutdown {
                primary: Box::new(rendering("")),
                shutdown: Box::new(BuildError::Viewer),
            },
            "rendering failed: Build",
            "  Render shutdown failed\n  rendering failed\n  Build or reinstall the matching @mokly/viewer package.\n",
        ),
        (
            "a secret that ends in the colon after a cause without a nested cause",
            rendering("consumer to: "),
            "to: ",
            "  rendering failed\n  consumer [redacted]\n",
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

#[test]
fn a_secret_that_spans_the_crate_tag_of_a_catalogue_diagnostic_is_hidden_in_its_cause() {
    let failure = || CssError::Import {
        stylesheet: "ui/a.css".into(),
        specifier: "./gone.css".into(),
    };
    let error = BuildError::Catalogue {
        source: CatalogueError::Runtime {
            source: failure().diagnostic().unwrap(),
            cause: Some(Box::new(failure())),
        },
    };
    let words = "could not resolve CSS @import in ";
    let end = ": ./gone.css; use an existing stylesheet inside repoRoot\n";
    assert_eq!(
        causes(&error, &Redactor::default()),
        format!("Diagnostic causes:\n  catalogue preparation failed\n  {words}ui/a.css{end}")
    );
    let secret = format!("css/build-invalid] {words}ui/a");
    let hidden = causes(&error, &Redactor::collect(&[], Some(&secret)));
    assert!(!hidden.contains("ui/a"), "{hidden}");
}
