//! Every runtime failure keeps its base policy and diagnostic category through wrappers.

use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_html::error::HtmlError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::build::BuildChanges;
use crate::changes_diagnostics;
use crate::output::Mode;
use crate::redaction::{Message, Redactor, SafeText};

/// The text of a message, with no secret to hide.
fn text(message: &Message) -> SafeText {
    Redactor::default().redact(message)
}

#[test]
fn every_runtime_category_has_an_explicit_historical_outcome() {
    for (code, reason) in [
        (RuntimeCode::Cancelled, None),
        (RuntimeCode::Protocol, None),
        (RuntimeCode::Timeout, Some("base runtime timed out")),
        (RuntimeCode::Unavailable, Some("base runtime unavailable")),
        (RuntimeCode::Version, Some("base runtime version mismatch")),
        (RuntimeCode::Configuration, Some("base validation failed")),
        (RuntimeCode::Build, Some("base validation failed")),
        (RuntimeCode::Bundle, Some("base validation failed")),
        (RuntimeCode::Render, Some("base validation failed")),
    ] {
        for layer in ["catalogue", "graph", "html", "css"] {
            let diagnostic = RuntimeDiagnostic {
                code,
                message: MessageText::new().input("authored diagnostic"),
            };
            let source = match layer {
                "catalogue" => Error::Catalogue {
                    source: CatalogueError::Runtime {
                        source: diagnostic,
                        cause: None,
                    },
                },
                "html" => Error::Graph {
                    source: GraphError::Html {
                        source: HtmlError::Route {
                            route: "home/index.html".into(),
                            source: Box::new(HtmlError::Runtime { source: diagnostic }),
                        },
                    },
                },
                "css" => Error::Graph {
                    source: GraphError::Css {
                        source: CssError::Runtime { source: diagnostic },
                    },
                },
                _ => Error::Graph {
                    source: GraphError::Runtime { source: diagnostic },
                },
            };
            let error = Error::Base {
                commit: "a".repeat(40),
                scripts_off: false,
                source: Box::new(source),
            };
            match (
                reason,
                changes_diagnostics::unavailable(&error, "fixture-base"),
            ) {
                (None, None) => assert!(
                    text(&changes_diagnostics::failure_detail(&error, Mode::Plain))
                        .ends_with("authored diagnostic")
                ),
                (
                    Some(expected),
                    Some(BuildChanges::Unavailable {
                        reason,
                        diagnostics,
                        ..
                    }),
                ) => {
                    assert_eq!(reason.as_str(), expected);
                    assert_eq!(text(&diagnostics[0].message), "authored diagnostic");
                    assert_eq!(
                        diagnostics[0].code.presentation().0.as_str(),
                        if code == RuntimeCode::Configuration {
                            "config-invalid"
                        } else {
                            "build-invalid"
                        }
                    );
                }
                _ => panic!("unexpected {code:?} at {layer}"),
            }
        }
    }
}

#[test]
fn a_fatal_runtime_failure_takes_precedence_over_historical_validation() {
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: false,
        source: Box::new(Error::Graph {
            source: GraphError::Attempt {
                failures: vec![
                    GraphError::Runtime {
                        source: RuntimeDiagnostic {
                            code: RuntimeCode::Build,
                            message: MessageText::from(fixed!("invalid base input")),
                        },
                    },
                    GraphError::Runtime {
                        source: RuntimeDiagnostic {
                            code: RuntimeCode::Protocol,
                            message: MessageText::from(fixed!("bad frame")),
                        },
                    },
                ],
                warnings: Vec::new(),
            },
        }),
    };
    assert!(changes_diagnostics::unavailable(&error, "fixture-base").is_none());
    assert!(text(&changes_diagnostics::failure_detail(&error, Mode::Plain)).contains("bad frame"));
}
