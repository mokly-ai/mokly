//! A catalogue failure that the catalogue writes keeps Mokly's words when a
//! short secret also occurs in them, and the secret in each value stays
//! hidden. Each value keeps its bytes.

use std::io;

use mokly_catalogue::config_validation;
use mokly_catalogue::error::{CatalogueError, InternalError};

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
