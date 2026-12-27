//! Serve shows each diagnostic of a base that makes Changes unavailable, as `build` and
//! `publish` show it.

use std::sync::Arc;

use mokly_catalogue::diagnostic::{Code, Issue};
use mokly_catalogue::error::CatalogueError;
use mokly_compare::error::Error;
use mokly_git::error::Error as GitError;
use mokly_graph::error::GraphError;
use mokly_html::diagnostic_code;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_server::error::ServerError;

use crate::output::{Mode, Style};
use crate::redaction::Redactor;
use crate::{changes_diagnostics, changes_output, serve_errors, serve_output};

const COMMIT: &str = "0123456789012345678901234567890123456789";
const HINT: &str = "If this base needs lifecycle scripts, enable `review.baseInstallScripts` or use `--base-install-scripts`.";

fn style(mode: Mode) -> Style {
    Style {
        mode,
        color: false,
        ascii: false,
        columns: 200,
    }
}

fn base(scripts_off: bool, source: Error) -> Error {
    Error::Base {
        commit: COMMIT.into(),
        scripts_off,
        source: Box::new(source),
    }
}

fn catalogue(scripts_off: bool) -> Error {
    base(
        scripts_off,
        Error::Catalogue {
            source: CatalogueError::Invalid {
                issues: vec![
                    Issue::new(
                        Code::DuplicatePath,
                        MessageText::new().input(
                            "path home is defined twice:\n  specs/first.html\n  specs/secret-token.html",
                        ),
                    ),
                    Issue::new(
                        Code::InvalidMetadata,
                        MessageText::new().input("invalid title secret-token\nforged"),
                    ),
                ],
                warnings: Vec::new(),
            },
        },
    )
}

fn graph() -> Error {
    let failure = |route: &str, message| GraphError::Invalid {
        route: route.into(),
        message,
        code: diagnostic_code::Code::BuildInvalid,
    };
    base(
        false,
        Error::Graph {
            source: GraphError::Attempt {
                failures: vec![
                    failure("home/index.html", fixed!("first render failed").into()),
                    failure("about/index.html", fixed!("second render failed").into()),
                ],
                warnings: Vec::new(),
            },
        },
    )
}

fn limit() -> Error {
    let source = Arc::new(Error::Limit {
        path: "specs/large.html".into(),
        source: GitError::ByteLimit { limit: 64 },
    });
    base(false, Error::SourceFailure { source })
}

fn conversion(source: GitError) -> Error {
    base(
        false,
        Error::Git {
            source: GitError::Conversion {
                path: "logo.png".into(),
                source: Box::new(source),
            },
        },
    )
}

/// The base lines of `build` and `publish`.
fn build(mode: Mode, error: &Error) -> String {
    let changes = changes_diagnostics::unavailable(error, "origin/main")
        .expect("this base must make Changes unavailable");
    changes_output::diagnostics(&style(mode), &changes, &redactor()).to_string()
}

/// The error block and the `Changes unavailable` line of Serve.
fn serve(mode: Mode, error: Error) -> (String, String) {
    let error = ServerError::Comparison {
        source: Box::new(error),
    };
    let block = serve_errors::failure(&style(mode), &error, &redactor());
    let reason = serve_errors::changes_reason(&error, mode);
    let status = serve_output::changes_unavailable(&style(mode), &reason, &redactor());
    (block.to_string(), status.to_string())
}

fn redactor() -> Redactor {
    Redactor::collect(&[], Some("secret-token"))
}

#[test]
fn plain_serve_prints_each_issue_of_the_base_catalogue_with_its_location_lines() {
    let first = format!(
        "base {COMMIT}: [mokly/build-invalid] [mokly/duplicate-path] path home is defined twice:\n  specs/first.html\n  specs/[redacted].html\n"
    );
    let second = format!(
        "base {COMMIT}: [mokly/build-invalid] [mokly/invalid-metadata] invalid title [redacted]\\u000aforged"
    );
    assert_eq!(
        build(Mode::Plain, &catalogue(false)),
        format!("{first}{second}\n")
    );
    assert_eq!(
        serve(Mode::Plain, catalogue(false)),
        (
            format!("[mokly/review-invalid] {first}[mokly/review-invalid] {second}\n"),
            String::new()
        )
    );
    assert_eq!(
        serve(Mode::Plain, catalogue(true)).0,
        format!("[mokly/review-invalid] {first}[mokly/review-invalid] {second}. {HINT}\n"),
        "the scripts hint stays the one recovery action of the error"
    );
}

#[test]
fn the_scripts_hint_does_not_change_the_last_location() {
    let error = base(
        true,
        Error::Catalogue {
            source: CatalogueError::Invalid {
                issues: vec![Issue::new(
                    Code::DuplicatePath,
                    MessageText::new().input(
                        "path home is defined twice:\n  specs/first.html\n  specs/last.html",
                    ),
                )],
                warnings: Vec::new(),
            },
        },
    );
    assert_eq!(
        serve(Mode::Plain, error).0,
        format!(
            "[mokly/review-invalid] base {COMMIT}: [mokly/build-invalid] [mokly/duplicate-path] path home is defined twice:\n  specs/first.html\n  specs/last.html\n  {HINT}\n"
        )
    );
}

#[test]
fn a_secret_that_starts_in_a_tag_of_a_base_failure_is_hidden() {
    for (secret, error, end) in [
        (
            ": [mokly-compare/source] [mokly-compare/limit] specs/large",
            limit(),
            "[redacted].html: source bytes exceed 64 bytes",
        ),
        (
            "checkout] logo",
            conversion(GitError::CheckoutFailed { stderr: Vec::new() }),
            ": [mokly/build-invalid] [redacted].png: checkout filter failed",
        ),
    ] {
        let source = Box::new(error);
        let redactor = Redactor::collect(&[], Some(secret));
        assert_eq!(
            serve_errors::failure(
                &style(Mode::Plain),
                &ServerError::Comparison { source },
                &redactor
            ),
            format!("[mokly/review-invalid] base {COMMIT}{end}\n")
        );
    }
}

#[test]
fn rich_serve_prints_each_issue_of_the_base_catalogue_in_one_block() {
    for (scripts_off, hint) in [
        (false, "Fix the reported comparison input and retry."),
        (true, HINT),
    ] {
        assert_eq!(
            serve(Mode::Rich, catalogue(scripts_off)),
            (
                format!(
                    "✖ The comparison could not be created.  [mokly/review-invalid]\n\
                     \u{20} base {COMMIT}: [mokly/build-invalid] [mokly/duplicate-path] path home is defined twice:\n\
                     \u{20}   specs/first.html\n\
                     \u{20}   specs/[redacted].html\n\
                     \u{20} base {COMMIT}: [mokly/build-invalid] [mokly/invalid-metadata] invalid title [redacted]\\u000aforged\n\
                     \u{20} {hint}\n"
                ),
                format!(
                    "  ! Changes unavailable · base {COMMIT}: [mokly/duplicate-path] path home is defined twice:\n"
                )
            )
        );
    }
}

#[test]
fn serve_prints_the_base_lines_of_build_for_each_other_failure() {
    for (case, error, details, reason) in [
        (
            "graph",
            graph as fn() -> Error,
            vec!["first render failed", "second render failed"],
            "first render failed",
        ),
        (
            "limit",
            limit,
            vec!["specs/large.html: source bytes exceed 64 bytes"],
            "specs/large.html: source bytes exceed 64 bytes",
        ),
        (
            "failed filter",
            || conversion(GitError::CheckoutFailed { stderr: Vec::new() }),
            vec!["logo.png: checkout filter failed"],
            "logo.png: checkout filter failed",
        ),
        (
            "failed Git",
            || {
                conversion(GitError::CommandFailed {
                    status: Some(128),
                    stderr: b"fatal: secret-token".to_vec(),
                })
            },
            vec!["logo.png: Git exited with status 128"],
            "logo.png: Git exited with status 128",
        ),
        (
            "stopped Git",
            || {
                conversion(GitError::CommandFailed {
                    status: None,
                    stderr: Vec::new(),
                })
            },
            vec!["logo.png: Git ended without an exit status"],
            "logo.png: Git ended without an exit status",
        ),
    ] {
        let lines = |prefix: &str| -> String {
            details
                .iter()
                .map(|detail| format!("{prefix}base {COMMIT}: [mokly/build-invalid] {detail}\n"))
                .collect()
        };
        assert_eq!(build(Mode::Plain, &error()), lines(""), "{case}");
        assert_eq!(
            serve(Mode::Plain, error()).0,
            lines("[mokly/review-invalid] "),
            "{case}"
        );
        let (block, status) = serve(Mode::Rich, error());
        assert_eq!(
            block,
            format!(
                "✖ The comparison could not be created.  [mokly/review-invalid]\n{}  Fix the reported comparison input and retry.\n",
                lines("  ")
            ),
            "{case}"
        );
        assert_eq!(
            status,
            format!("  ! Changes unavailable · base {COMMIT}: {reason}\n"),
            "{case}"
        );
    }
}
