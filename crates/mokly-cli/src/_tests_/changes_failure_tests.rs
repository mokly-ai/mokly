//! Strict warning counts wait for base preparation; internal results remain failures.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::ConfigLoaderMock;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::preparation::CatalogueBuilderMock;
use mokly_compare::base_render::{BasePreparationError, ChangesServiceMock};
use mokly_compare::error::Error;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_server::error::ServerError;
use unimock::{MockFn, Unimock, matching};

use crate::build::{BuildChanges, BuildError, BuildService, CatalogueBuild};
use crate::cancellation::BuildCancellation;
use crate::changes_diagnostics;
use crate::codes::Code;
use crate::output::Mode;
use crate::redaction::{Message, Redactor, SafeText};
use crate::serve_errors::changes_reason;

use super::build_tests::{capture_head, config, graphs, options, prepared};

const HINT: &str = "If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`.";

/// The text of a message, with no secret to hide.
fn text(message: &Message) -> SafeText {
    Redactor::default().redact(message)
}

#[test]
fn strict_reports_head_and_base_preparation_warnings_after_classification() {
    let head = Warning {
        code: "html-unused-props",
        subject: WarningSubject::Entry("home".into()),
        message: MessageText::from(fixed!("unused")),
    };
    let preparation = Warning {
        code: "base-dependencies",
        subject: WarningSubject::Entry("base".into()),
        message: MessageText::from(fixed!("fallback")),
    };
    let (graphs, _guards) = graphs(vec![head.clone()]);
    let service: &dyn BuildService = &CatalogueBuild {
        inputs: None,
        cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        config: Arc::new(Unimock::new(
            ConfigLoaderMock::load
                .next_call(matching!(_, _))
                .returns(Ok(config())),
        )),
        catalogue: Arc::new(Unimock::new(
            CatalogueBuilderMock::prepare
                .next_call(matching!(_, _))
                .returns(Ok(prepared(vec![head.clone()]))),
        )),
        graphs,
        changes: Arc::new(Unimock::new((
            ChangesServiceMock::prepare_build
                .next_call(matching!(_, _))
                .returns(Err(Error::Base {
                    commit: "a".repeat(40),
                    scripts_off: false,
                    source: Box::new(Error::Catalogue {
                        source: CatalogueError::Invalid {
                            issues: Vec::new(),
                            warnings: vec![preparation.clone()],
                        },
                    }),
                })),
            capture_head(),
        ))),
    };
    let mut options = options();
    options.no_changes = false;
    options.strict = true;
    let error = service.run(Path::new("/repo"), &options).unwrap_err();
    assert_eq!(
        error.to_string(),
        "[mokly-cli/build] 1 build warning(s) with --strict"
    );
    let BuildError::Strict { warnings } = error else {
        panic!()
    };
    assert_eq!(warnings.len(), 2);
    assert!(warnings.contains(&head));
    assert!(warnings.contains(&preparation));
}

#[test]
fn failed_base_install_diagnostic_names_the_scripts_opt_in() {
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: true,
        source: Box::new(Error::Graph {
            source: mokly_graph::error::GraphError::Invalid {
                route: "base/index.html".into(),
                message: fixed!("render failed").into(),
                code: mokly_html::diagnostic_code::Code::BuildInvalid,
            },
        }),
    };
    let message = text(&changes_diagnostics::failure_detail(&error, Mode::Plain));
    assert!(message.contains("review.baseInstallScripts"));
    assert!(message.contains("--base-install-scripts"));
    let expected = format!("base {}: render failed. {HINT}", "a".repeat(40));
    assert_eq!(message, expected);
}

#[test]
fn capture_failure_with_scripts_off_base_keeps_the_hint_in_each_detail_path() {
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: true,
        source: Box::new(Error::Graph {
            source: mokly_graph::error::GraphError::Invalid {
                route: "base/index.html".into(),
                message: fixed!("render failed.").into(),
                code: mokly_html::diagnostic_code::Code::BuildInvalid,
            },
        }),
    };
    let detail = text(&changes_diagnostics::failure_detail(&error, Mode::Plain));
    assert!(detail.contains(&format!("base {}", "a".repeat(40))));
    assert!(detail.ends_with("--base-install-scripts`."));
    assert!(!detail.contains(".."));
    let expected = format!("base {}: render failed. {HINT}", "a".repeat(40));
    assert_eq!(detail, expected);
    let Some(BuildChanges::Unavailable {
        base_ref,
        base_commit,
        diagnostics,
        ..
    }) = changes_diagnostics::unavailable(&error, "fixture-base")
    else {
        panic!("render failure must make Changes unavailable");
    };
    assert_eq!(base_ref, "fixture-base");
    assert_eq!(base_commit, "a".repeat(40));
    assert!(matches!(
        changes_diagnostics::failure_code(&error),
        Code::ReviewInvalid
    ));
    assert!(
        diagnostics
            .iter()
            .any(|diagnostic| { text(&diagnostic.message).ends_with("--base-install-scripts`.") })
    );
    let serve_reason = text(&changes_reason(
        &ServerError::Comparison {
            source: Box::new(error),
        },
        Mode::Plain,
    ));
    assert!(serve_reason.ends_with("--base-install-scripts`."));
}

#[test]
fn preparation_error_prefix_does_not_change_cli_details() {
    let prepared = BasePreparationError::new(false, Error::Cancelled);
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: prepared.scripts_off,
        source: prepared.source,
    };
    let expected = format!("base {}: build cancelled", "a".repeat(40));
    assert_eq!(
        text(&changes_diagnostics::failure_detail(&error, Mode::Plain)),
        expected
    );
    let serve = ServerError::Comparison {
        source: Box::new(error),
    };
    assert_eq!(text(&changes_reason(&serve, Mode::Plain)), expected);
}

#[test]
fn scripts_off_base_validation_adds_a_separate_opt_in_diagnostic() {
    for scripts_off in [false, true] {
        let source = Error::Graph {
            source: mokly_graph::error::GraphError::Invalid {
                route: "base/index.html".into(),
                message: fixed!("render failed").into(),
                code: mokly_html::diagnostic_code::Code::BuildInvalid,
            },
        };
        let error = Error::Base {
            commit: "a".repeat(40),
            scripts_off,
            source: Box::new(source),
        };
        let Some(BuildChanges::Unavailable { diagnostics, .. }) =
            changes_diagnostics::unavailable(&error, "fixture-base")
        else {
            panic!("invalid base must make Changes unavailable");
        };
        assert_eq!(diagnostics.len(), if scripts_off { 2 } else { 1 });
        assert!(matches!(diagnostics[0].code, Code::BuildInvalid));
        assert_eq!(text(&diagnostics[0].message), "render failed");
        if scripts_off {
            assert!(matches!(diagnostics[1].code, Code::BuildInvalid));
            assert_eq!(
                text(&diagnostics[1].message),
                "If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`."
            );
        }
    }
}

#[test]
fn source_limits_are_unavailable_and_name_the_limit_and_requested_path() {
    for source in [
        mokly_git::error::Error::FileCount { limit: 3 },
        mokly_git::error::Error::ByteLimit { limit: 64 },
        mokly_git::error::Error::NodeCount { limit: 7 },
        mokly_git::error::Error::OutputLimit { limit: 128 },
    ] {
        let error = Error::Base {
            commit: "a".repeat(40),
            scripts_off: false,
            source: Box::new(Error::SourceFailure {
                source: Arc::new(Error::Limit {
                    path: "specs/large.html".into(),
                    source,
                }),
            }),
        };
        let Some(BuildChanges::Unavailable {
            reason,
            diagnostics,
            ..
        }) = changes_diagnostics::unavailable(&error, "fixture-base")
        else {
            panic!("limit must be unavailable")
        };
        assert_eq!(reason.as_str(), "comparison limit reached");
        assert!(text(&diagnostics[0].message).starts_with("specs/large.html: "));
        assert!(
            text(&diagnostics[0].message).contains("3")
                || text(&diagnostics[0].message).contains("64")
                || text(&diagnostics[0].message).contains("7")
                || text(&diagnostics[0].message).contains("128")
        );
    }
}

#[test]
fn a_secret_that_starts_in_the_tag_of_a_limit_is_hidden() {
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: false,
        source: Box::new(Error::Limit {
            path: "src".into(),
            source: mokly_git::error::Error::BlobLimit {
                path: "src/a.png".into(),
                limit: 9,
            },
        }),
    };
    let Some(BuildChanges::Unavailable { diagnostics, .. }) =
        changes_diagnostics::unavailable(&error, "fixture-base")
    else {
        panic!("limit must be unavailable");
    };
    let redactor = Redactor::collect(&[], Some("read] src/a"));
    assert_eq!(
        redactor.redact(&diagnostics[0].message),
        "src: [redacted].png: source bytes exceed 9 bytes"
    );
}

#[test]
fn scripts_off_limit_diagnostic_keeps_the_opt_in_hint() {
    let error = Error::Base {
        commit: "a".repeat(40),
        scripts_off: true,
        source: Box::new(Error::Limit {
            path: "specs/large.html".into(),
            source: mokly_git::error::Error::ByteLimit { limit: 64 },
        }),
    };
    let Some(BuildChanges::Unavailable { diagnostics, .. }) =
        changes_diagnostics::unavailable(&error, "fixture-base")
    else {
        panic!("limit must be unavailable");
    };
    assert_eq!(diagnostics.len(), 2);
    assert!(text(&diagnostics[0].message).contains("specs/large.html"));
    assert!(text(&diagnostics[1].message).contains("review.baseInstallScripts"));
    assert!(text(&diagnostics[1].message).contains("--base-install-scripts"));
}
