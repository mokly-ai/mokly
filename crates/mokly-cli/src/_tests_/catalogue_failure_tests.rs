//! A catalogue failure that the catalogue writes keeps Mokly's words when a
//! short secret also occurs in them, and the secret in each value stays
//! hidden. Each value keeps its bytes.

use std::io;

use mokly_catalogue::config_validation;
use mokly_catalogue::error::{CatalogueError, InternalError};
use mokly_css::error::{CssError, TransformFailure};
use mokly_graph::error::GraphError;
use mokly_model::message_text::MessageText;

use crate::build::BuildError;
use crate::build_output::failure_diagnostics;
use crate::output::{Mode, Style};
use crate::redaction::Redactor;

const PLAIN: Style = Style {
    mode: Mode::Plain,
    color: false,
    ascii: false,
    columns: 80,
};

#[test]
fn short_secret_leaves_the_words_of_a_configuration_issue_unchanged() {
    let Err(source) = config_validation::parse(r#"{"extra":true}"#, "mokly.config.json") else {
        panic!("a configuration with an unknown field must be invalid");
    };
    assert_eq!(
        failure_diagnostics(
            &PLAIN,
            &BuildError::Catalogue { source },
            &Redactor::collect(&[], Some("e")),
        ),
        "[mokly/config-invalid] mokly.config.json:1:2: unknown configuration field: [redacted]xtra\n"
    );
}

#[test]
fn short_secret_leaves_the_words_of_a_catalogue_internal_error_unchanged() {
    let source = CatalogueError::Internal(InternalError::Provider {
        source: Box::new(io::Error::other("sidecar exited")),
    });
    assert_eq!(
        failure_diagnostics(
            &PLAIN,
            &BuildError::Catalogue { source },
            &Redactor::collect(&[], Some("e")),
        ),
        "[mokly/build-invalid] [mokly-catalogue/internal] runtime adapter failed: sid[redacted]car [redacted]xit[redacted]d\n"
    );
}

#[test]
fn missing_configuration_line_keeps_a_searched_path_that_holds_a_tag() {
    let source = CatalogueError::ConfigMissing {
        searched: vec!["/work/[mokly-x] y".into(), "/work".into(), "/".into()],
    };
    assert_eq!(
        failure_diagnostics(
            &PLAIN,
            &BuildError::Catalogue { source },
            &Redactor::default(),
        ),
        "[mokly/config-missing] no mokly.config.json found; searched: /work/[mokly-x] y, /work, /\n"
    );
}

/// A module stylesheet fails in the describe step, and a configured one in the graph step.
#[test]
fn a_secret_that_spans_the_crate_tag_of_a_stylesheet_failure_stays_hidden_in_each_step() {
    for (source, secret) in [
        (
            CssError::RootRoute {
                path: "src/my cards/a.tsx".into(),
            },
            "css/build-invalid] cannot deliver imported CSS for src/my",
        ),
        (
            CssError::Transform {
                message: MessageText::new().input("src/my cards/a.css is invalid"),
                kind: TransformFailure::Syntax,
            },
            "css/build-invalid] src/my",
        ),
    ] {
        let redactor = Redactor::collect(&[], Some(secret));
        let line = |failure| failure_diagnostics(&PLAIN, &failure, &redactor);
        let describe = line(BuildError::Catalogue {
            source: CatalogueError::Runtime {
                source: source.diagnostic().unwrap(),
                cause: None,
            },
        });
        let graph = line(BuildError::Rendering {
            source: Box::new(GraphError::Css { source }),
            warnings: Vec::new(),
        });
        assert!(!describe.contains("src/my"), "{describe}");
        assert_eq!(describe, graph);
    }
}
