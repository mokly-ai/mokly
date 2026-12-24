//! The failure block hides a secret that spans the text that a failed
//! comparison or a failed Git read prints in other words, or leaves out.

use std::io;
use std::sync::Arc;

use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_css::error::{CssError, TransformFailure};
use mokly_git::error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_html::diagnostic_code::Code;
use mokly_html::error::HtmlError;
use mokly_model::catalogue::SourceLocation;
use mokly_model::diagnostic::{Diagnostic, DiagnosticCode};
use mokly_model::error::ModelError;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::build::BuildError;

use super::combined_block_tests::{block, check};

fn comparison(base_ref: &str, source: Error) -> BuildError {
    BuildError::Comparison {
        base_ref: base_ref.into(),
        source: Box::new(source),
        warnings: vec![],
    }
}

fn base(commit: &str, source: Error) -> Error {
    Error::Base {
        commit: commit.into(),
        scripts_off: true,
        source: Box::new(source),
    }
}

fn runtime(message: &str) -> RuntimeDiagnostic {
    RuntimeDiagnostic {
        code: RuntimeCode::Protocol,
        message: MessageText::new().input(message),
    }
}

fn attempt(failures: Vec<GraphError>) -> Error {
    Error::Graph {
        source: GraphError::Attempt {
            failures,
            warnings: vec![],
        },
    }
}

fn html(source: HtmlError) -> GraphError {
    GraphError::Document {
        entry: "entry".into(),
        source: Box::new(GraphError::Html {
            source: HtmlError::Attempt {
                source: Box::new(source),
                warnings: vec![],
            },
        }),
    }
}

fn routed(route: &str, message: &str) -> GraphError {
    html(HtmlError::Route {
        route: route.into(),
        source: Box::new(HtmlError::Runtime {
            source: runtime(message),
        }),
    })
}

fn located(path: &str, line: usize, column: usize, export: Option<&str>) -> GraphError {
    html(HtmlError::Located {
        location: SourceLocation {
            path: path.into(),
            line,
            column,
            export: export.map(Into::into),
        },
        source: Box::new(HtmlError::FragmentUnavailable {
            handle: "handle".into(),
        }),
    })
}

#[test]
fn a_secret_across_the_words_of_a_failed_comparison_is_hidden() {
    let outside = || Error::LocalOutside { path: "ken".into() };
    let cases = [
        (
            "a secret across the words before the base ref",
            comparison("to", outside()),
            "comparison against \"to",
            "[mokly/review-invalid] [redacted]\" failed: [mokly-compare/dependencies] local package is outside the repository: \"ken\"\n",
        ),
        (
            "a secret across the words that the block prints",
            comparison("to", outside()),
            "against base ref \"to",
            "[mokly/review-invalid] comparison [redacted]\" failed: [mokly-compare/dependencies] local package is outside the repository: \"ken\"\n",
        ),
        (
            "a secret of Mokly's words only",
            comparison("to", outside()),
            "comparison against \"",
            "[mokly/review-invalid] comparison against base ref \"to\" failed: [mokly-compare/dependencies] local package is outside the repository: \"ken\"\n",
        ),
        (
            "a secret across the exit status of a Git command",
            comparison(
                "main",
                base(
                    "ken",
                    Error::Git {
                        source: error::Error::CommandFailed {
                            status: Some(3),
                            stderr: b"fatal".to_vec(),
                        },
                    },
                ),
            ),
            "ken: [mokly-compare/git] [mokly-git/command] Git exited with status Some(3)",
            "[mokly/git-failed] comparison against base ref \"main\" failed: base [redacted]: fatal. If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`.\n",
        ),
        (
            "a secret across a repeated failure, which prints once",
            comparison(
                "main",
                attempt(vec![
                    routed("first", "again"),
                    routed("second", "again"),
                    routed("third", "ken end"),
                    routed("fourth", "again"),
                ]),
            ),
            "second: [mokly-html/runtime] [mokly-model/runtime] again\n[mokly-graph/build-invalid] [mokly-graph/build-invalid] [mokly-html/build-invalid] [mokly-html] third: [mokly-html/runtime] [mokly-model/runtime] ken",
            "[mokly/build-invalid] comparison against base ref \"main\" failed: again\\u000a[redacted] end\n",
        ),
        (
            "a secret across the text of a failed Git read",
            comparison(
                "to",
                Error::Git {
                    source: error::Error::NoMergeBase,
                },
            ),
            "to\" failed: [mokly-compare/git] [mokly-git/base] histories",
            "[mokly/git-failed] Git information could not be read for [redacted]. Check the repository and configured base.\n",
        ),
        (
            "a secret across the text of a failed Git read of a build",
            BuildError::Git {
                base: "to".into(),
                source: error::Error::NoMergeBase,
            },
            "for to: [mokly-git/base] histories",
            "[mokly/git-failed] Git information could not be read [redacted]. Check the repository and configured base.\n",
        ),
    ];
    for (case, error, secret, expected) in cases {
        assert_eq!(block(&error, Some(secret)), expected, "{case}");
    }
}

/// Checks each way in which the block changes the text of the cause: a tag
/// that it leaves out, and other words, with a digit in each value.
#[test]
fn no_digit_of_a_secret_prints_in_a_comparison_failure_block() {
    let failures = [
        comparison(
            "1",
            base(
                "2",
                Error::Git {
                    source: error::Error::CommandFailed {
                        status: None,
                        stderr: b"fatal".to_vec(),
                    },
                },
            ),
        ),
        comparison(
            "1",
            Error::SourceFailure {
                source: Arc::new(Error::LocalOutside { path: "2".into() }),
            },
        ),
        comparison(
            "1",
            base(
                "2",
                Error::Catalogue {
                    source: CatalogueError::Runtime {
                        source: runtime("3"),
                    },
                },
            ),
        ),
        comparison("1", base("2", Error::Cancelled)),
        comparison(
            "1",
            Error::Git {
                source: error::Error::NotRegular { path: "2".into() },
            },
        ),
        BuildError::Git {
            base: "1".into(),
            source: error::Error::NotRegular { path: "2".into() },
        },
        comparison(
            "1",
            attempt(vec![
                GraphError::Runtime {
                    source: runtime("2"),
                },
                GraphError::InputsChanged { path: "3".into() },
                GraphError::Css {
                    source: CssError::Runtime {
                        source: runtime("4"),
                    },
                },
                routed("5", "6"),
                GraphError::Invalid {
                    code: Code::BuildInvalid,
                    route: "route".into(),
                    message: MessageText::new().input("7"),
                },
                GraphError::Internal(InternalError::MissingViewClosure { route: "8".into() }),
            ]),
        ),
        comparison(
            "1",
            attempt(vec![
                GraphError::Css {
                    source: CssError::Internal(mokly_css::error::InternalError::Provider {
                        source: "2".into(),
                    }),
                },
                GraphError::Css {
                    source: CssError::Transform {
                        kind: TransformFailure::Syntax,
                        message: MessageText::new().input("3"),
                    },
                },
                html(HtmlError::Internal(
                    mokly_html::error::InternalError::MissingPropValidator { entry: "4".into() },
                )),
                html(HtmlError::Props {
                    source: ModelError::Internal(mokly_model::error::InternalError::Json {
                        source: serde_json::Error::io(io::Error::other("5")),
                    }),
                }),
            ]),
        ),
        comparison(
            "1",
            attempt(vec![
                html(HtmlError::Route {
                    route: "2".into(),
                    source: Box::new(HtmlError::FragmentUnavailable { handle: "3".into() }),
                }),
                located("4", 0, 0, None),
                located("7", 8, 9, Some("export")),
            ]),
        ),
        comparison(
            "1",
            attempt(vec![
                html(HtmlError::Invalid {
                    code: Code::HtmlProps,
                    message: MessageText::new().input("2"),
                    location: Some(SourceLocation {
                        path: "page".into(),
                        line: 0,
                        column: 0,
                        export: None,
                    }),
                }),
                html(HtmlError::Props {
                    source: ModelError::Props(Diagnostic {
                        code: DiagnosticCode::ComponentProps,
                        entry: "3".into(),
                        variant: None,
                        path: "4".into(),
                        message: MessageText::new().input("5"),
                    }),
                }),
            ]),
        ),
    ];
    for failure in &failures {
        check(failure);
    }
}
