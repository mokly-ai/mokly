//! A runtime, schema, or props diagnostic that a Mokly crate writes keeps
//! Mokly's words when a short secret also occurs in them, and the secret in
//! each value stays hidden. Each value keeps its bytes.

use mokly_css::error::CssError;
use mokly_graph::error::GraphError;
use mokly_html::error::HtmlError;
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::validation::PropValidator;
use mokly_sidecar::postcss_failure::PostcssFailure;
use serde_json::json;

use crate::build::BuildError;
use crate::build_output::failure_diagnostics;
use crate::output::{Mode, Style};
use crate::redaction::{Redactor, SafeText};

const PLAIN: Style = Style {
    mode: Mode::Plain,
    color: false,
    ascii: false,
    columns: 80,
};

/// The plain failure lines of a render failure, with the secret `e`.
fn lines(source: GraphError) -> SafeText {
    failure_diagnostics(
        &PLAIN,
        &BuildError::Rendering {
            source: Box::new(source),
            warnings: Vec::new(),
        },
        &Redactor::collect(&[], Some("e")),
    )
}

#[test]
fn short_secret_leaves_the_words_of_a_produced_runtime_diagnostic_unchanged() {
    let failure = PostcssFailure::Load {
        module: "postcss.config.mjs".into(),
        detail: "Unexpected token".into(),
    };
    let source = GraphError::Css {
        source: CssError::Runtime {
            source: failure.diagnostic(),
        },
    };
    assert_eq!(
        lines(source),
        "[mokly/config-invalid] could not load postcss module postcss.config.mjs: Un[redacted]xp[redacted]ct[redacted]d tok[redacted]n; default-export an object with plugins\n"
    );
}

#[test]
fn short_secret_leaves_the_words_of_a_produced_schema_diagnostic_unchanged() {
    let context = Context {
        entry: "components/button.js".into(),
        variant: None,
        kind: AuthoringKind::JavaScript,
    };
    let schema = json!({ "type": "object", "additionalProperties": false, "extra": true });
    let Err(source) = PropValidator::compile(&schema, &context) else {
        panic!("a schema with a keyword outside the profile must be invalid");
    };
    let source = GraphError::Html {
        source: HtmlError::Props { source },
    };
    assert_eq!(
        lines(source),
        "[mokly/build-invalid] [mokly/component-schema] compon[redacted]nts/button.js at \"/[redacted]xtra\": keyword is outside the prop schema profile\n"
    );
}
