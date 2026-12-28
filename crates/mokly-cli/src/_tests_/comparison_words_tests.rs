//! The failure block hides a secret that spans the text that a failed
//! comparison or a failed Git read prints in other words, or leaves out.

use mokly_compare::error::Error;
use mokly_git::error;
use mokly_graph::error::GraphError;
use mokly_html::error::HtmlError;
use mokly_model::diagnostic::{Diagnostic, DiagnosticCode};
use mokly_model::error::ModelError;
use mokly_model::escaped_input::Escape;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};

use crate::build::BuildError;

use super::combined_block_tests::block;
use super::comparison_secret_tests::{attempt, base, comparison, html, routed};

fn props(path: &str) -> GraphError {
    html(HtmlError::Props {
        source: ModelError::Props(Diagnostic {
            code: DiagnosticCode::ComponentProps,
            entry: "entry".into(),
            variant: None,
            path: path.into(),
            message: MessageText::new(),
        }),
    })
}

/// A failure whose text `a b` leaves out the second of two white space
/// characters.
fn spaced() -> GraphError {
    html(HtmlError::Runtime {
        source: RuntimeDiagnostic {
            code: RuntimeCode::Protocol,
            message: MessageText::new()
                .escaped_input("a\t", Escape::Attribute)
                .left_out(MessagePart::Input(" ".into()))
                .escaped_input("b", Escape::Attribute),
        },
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
            "a secret across the raw white space of a repeated failure",
            comparison(
                "main",
                attempt(vec![
                    routed("first", "a b"),
                    spaced(),
                    routed("third", "ken end"),
                ]),
            ),
            "\t b\nken",
            "[mokly/build-invalid] comparison against base ref \"main\" failed: a b\\u000a[redacted] end\n",
        ),
        (
            "a secret across the printed white space of a repeated failure",
            comparison(
                "main",
                attempt(vec![
                    routed("first", "a b"),
                    spaced(),
                    routed("third", "ken end"),
                ]),
            ),
            "a  b\nken",
            "[mokly/build-invalid] comparison against base ref \"main\" failed: a b\\u000a[redacted] end\n",
        ),
        (
            "a secret that reads one repeated failure twice",
            comparison(
                "main",
                attempt(vec![
                    routed("first", "again"),
                    routed("second", "again"),
                    routed("third", "ken end"),
                ]),
            ),
            "again[mokly-graph/build-invalid] [mokly-html/build-invalid] [mokly-html] second: [mokly-html/runtime] [mokly-model/runtime] again\nken",
            "[mokly/build-invalid] comparison against base ref \"main\" failed: again\\u000aken end\n",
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
        (
            "a secret across the escaped spelling of a base ref",
            comparison(
                "to\"ken\"",
                Error::Git {
                    source: error::Error::NoMergeBase,
                },
            ),
            "against \"to\\\"ken",
            "[mokly/git-failed] [redacted]\". Check the repository and configured base.\n",
        ),
        (
            "a secret into a repeated failure after the last line",
            comparison(
                "main",
                attempt(vec![routed("first", "again"), routed("second", "again")]),
            ),
            "in\n[mokly-graph/build-invalid] [mokly-graph/build-invalid] [mokly-html/build-invalid] [mokly-html] second",
            "[mokly/build-invalid] comparison against base ref \"main\" failed: aga[redacted]\n",
        ),
        (
            "a secret across an escaped value and the repeated failure after it",
            comparison("main", attempt(vec![props("a\tb"), props("a\tb")])),
            "a\\tb\": \n[mokly-graph/build-invalid] [mokly-graph/build-invalid] [mokly-html/build-invalid] [mokly-html/props] [mokly-model/props] component-props: entry at \"a\\tb",
            "[mokly/review-invalid] comparison against base ref \"main\" failed: [mokly/component-props] entry at \"[redacted]\n",
        ),
    ];
    for (case, error, secret, expected) in cases {
        assert_eq!(block(&error, Some(secret)), expected, "{case}");
    }
}
