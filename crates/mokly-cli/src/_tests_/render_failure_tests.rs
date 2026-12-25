//! A runtime, schema, or props diagnostic, a stylesheet error, an HTML error,
//! or a graph error that a Mokly crate writes keeps Mokly's words when a short
//! secret also occurs in them, and the secret in each value stays hidden. Each
//! value keeps its bytes.

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_css::error::CssError;
use mokly_css::modules;
use mokly_graph::error::GraphError;
use mokly_graph::route_inventory::RouteInventory;
use mokly_html::error::HtmlError;
use mokly_html::tree::Node;
use mokly_html::{controls, parse, url_safety};
use mokly_model::catalogue::SourceLocation;
use mokly_model::diagnostic::{AuthoringKind, Context};
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_model::validation::PropValidator;
use mokly_sidecar::error::ProtocolError;
use mokly_sidecar::postcss_failure::PostcssFailure;
use mokly_static::error::Error;
use serde_json::{Value, json};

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

/// The plain failure lines of a build failure, with the secret `e`.
fn failure_lines(failure: BuildError) -> SafeText {
    failure_diagnostics(&PLAIN, &failure, &Redactor::collect(&[], Some("e")))
}

/// The plain failure lines of a render failure, with the secret `e`.
fn lines(source: GraphError) -> SafeText {
    failure_lines(BuildError::Rendering {
        source: Box::new(source),
        warnings: Vec::new(),
    })
}

/// The stylesheet route collision that the route inventory of the graph
/// writes.
fn route_collision() -> GraphError {
    let mut routes = RouteInventory::default();
    routes.insert("styles/Theme.css", false).unwrap();
    let Err(source) = routes.insert("styles/theme.css", false) else {
        panic!("two stylesheet routes that differ only in case must collide");
    };
    source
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
fn short_secret_leaves_the_words_of_a_sidecar_protocol_diagnostic_unchanged() {
    let source = serde_json::from_str::<Value>("{").unwrap_err();
    let failure = mokly_sidecar::error::Error::Protocol(ProtocolError::Json { source });
    let Some(source) = failure.diagnostic() else {
        panic!("a malformed sidecar frame must have a runtime diagnostic");
    };
    assert_eq!(
        lines(GraphError::Runtime { source }),
        "[mokly/build-invalid] invalid JSON frame: EOF whil[redacted] parsing an obj[redacted]ct at lin[redacted] 1 column 1\n"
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

#[test]
fn short_secret_leaves_the_words_of_a_produced_stylesheet_error_unchanged() {
    let Err(source) = modules::scope("theme.module.css", "@value primary: red;") else {
        panic!("a CSS Modules @value rule must be unsupported");
    };
    assert_eq!(
        lines(GraphError::Css { source }),
        "[mokly/build-invalid] CSS Modules @value is unsupported in th[redacted]m[redacted].modul[redacted].css:1:1; use a CSS custom property or JavaScript constant\n"
    );
}

#[test]
fn short_secret_leaves_the_words_of_a_produced_html_error_unchanged() {
    let nodes = parse::html(DeliveredHtml::fragment(
        "<img src=\"data:image/png;base64,AA\">",
    ));
    let location = SourceLocation {
        path: "specs/home.screen.html".into(),
        line: 4,
        column: 1,
        export: None,
    };
    let Err(source) = url_safety::validate(&nodes, &location) else {
        panic!("a data URL in a composed document must be unsafe");
    };
    assert_eq!(
        lines(GraphError::Html { source }),
        "[mokly/build-invalid] sp[redacted]cs/hom[redacted].scr[redacted][redacted]n.html:4:1: unsafe rendered document: src on <img> is not an allowed URL: \"data:imag[redacted]/png;bas[redacted]64,AA\"; remove the dataurl loader from moduleResolution.loaders so that Mokly delivers the imported file\n"
    );
}

/// The failure of one view of the entry whose link control, in a source that
/// entries share, holds an element with the role.
fn control_failure(entry: &str, view: &str, role: &str) -> GraphError {
    let mut nodes = parse::html(DeliveredHtml::fragment(&format!(
        "<div to=\"demo/target\"><span role=\"{role}\">Open</span></div>"
    )));
    let Some(Node::Element(control)) = nodes.first_mut() else {
        panic!("the control must be the first node");
    };
    control.source = Some(SourceLocation {
        path: "specs/form.screen.html".into(),
        line: 6,
        column: 1,
        export: None,
    });
    let Err(source) = controls::adapt(&mut nodes, &format!("{entry}/index.{view}.html")) else {
        panic!("a control with the role {role} inside it must fail");
    };
    GraphError::Document {
        entry: entry.into(),
        source: Box::new(GraphError::Html { source }),
    }
}

#[test]
fn control_errors_of_one_entry_with_the_same_printed_text_print_once() {
    let source = GraphError::Attempt {
        failures: vec![
            control_failure("demo/form", "desktop", "button link"),
            control_failure("demo/form", "mobile", " button\t link "),
            control_failure("demo/form", "mobile.dark", "tab link"),
            control_failure("demo/other", "desktop", "button link"),
        ],
        warnings: Vec::new(),
    };
    assert_eq!(
        lines(source),
        "[mokly/build-invalid] sp[redacted]cs/form.scr[redacted][redacted]n.html:6:1: [mokly/html-attribute] MockLink child control contains <span role=\"button link\">; remove the nested interactive element\n\
         [mokly/build-invalid] sp[redacted]cs/form.scr[redacted][redacted]n.html:6:1: [mokly/html-attribute] MockLink child control contains <span role=\"tab link\">; remove the nested interactive element\n\
         [mokly/build-invalid] sp[redacted]cs/form.scr[redacted][redacted]n.html:6:1: [mokly/html-attribute] MockLink child control contains <span role=\"button link\">; remove the nested interactive element\n"
    );
}

#[test]
fn failures_of_one_entry_with_the_same_words_in_two_categories_both_print() {
    let failure = |code| GraphError::Runtime {
        source: RuntimeDiagnostic {
            code,
            message: MessageText::new().input("no plugin"),
        },
    };
    let source = GraphError::Attempt {
        failures: vec![
            failure(RuntimeCode::Configuration),
            failure(RuntimeCode::Render),
        ],
        warnings: Vec::new(),
    };
    assert_eq!(
        lines(source),
        "[mokly/config-invalid] no plugin\n[mokly/build-invalid] no plugin\n"
    );
}

#[test]
fn short_secret_leaves_the_words_of_a_produced_graph_error_unchanged() {
    assert_eq!(
        lines(route_collision()),
        "[mokly/build-invalid] stylesheet route collision: styl[redacted]s/th[redacted]m[redacted].css; rename one of the files whose stylesheets share this route\n"
    );
    let source = Error::Render {
        source: Box::new(route_collision()),
    };
    assert_eq!(
        failure_lines(BuildError::Static { source }),
        "[mokly/export-invalid] stylesheet route collision: styl[redacted]s/th[redacted]m[redacted].css; rename one of the files whose stylesheets share this route\n"
    );
}

#[test]
fn stylesheet_and_fragment_lines_keep_a_tag_inside_each_value() {
    let stylesheet = "styles/[mokly-x] theme.css";
    let cases = [
        (
            GraphError::Css {
                source: CssError::Import {
                    stylesheet: stylesheet.into(),
                    specifier: "./[mokly-x] base.css".into(),
                    lookups: None,
                },
            },
            "[mokly/build-invalid] could not resolve CSS @import in styl[redacted]s/[mokly-x] th[redacted]m[redacted].css: ./[mokly-x] bas[redacted].css; use an existing stylesheet inside repoRoot\n",
        ),
        (
            GraphError::Css {
                source: CssError::WorkspaceImport {
                    stylesheet: stylesheet.into(),
                    specifier: "@acme/[mokly-x] theme/index.css".into(),
                    package: "@acme/[mokly-x] theme".into(),
                    lookups: None,
                },
            },
            "[mokly/build-invalid] could not resolve CSS @import in styl[redacted]s/[mokly-x] th[redacted]m[redacted].css: @acm[redacted]/[mokly-x] th[redacted]m[redacted]/ind[redacted]x.css; set moduleResolution.sourcePackages for @acm[redacted]/[mokly-x] th[redacted]m[redacted]\n",
        ),
        (
            GraphError::Css {
                source: CssError::RootRoute {
                    path: "src/[mokly-x] my cards/teaser.tsx".into(),
                },
            },
            "[mokly/build-invalid] cannot deliver imported CSS for src/[mokly-x] my cards/t[redacted]as[redacted]r.tsx: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)\n",
        ),
        (
            GraphError::Css {
                source: CssError::PostcssUnavailable {
                    module: "[mokly-x] theme.postcss.mjs".into(),
                },
            },
            "[mokly/build-invalid] consumer PostCSS requires a sidecar: [mokly-x] th[redacted]m[redacted].postcss.mjs\n",
        ),
        (
            GraphError::Html {
                source: HtmlError::FragmentUnavailable {
                    handle: "[mokly-x] specs/card.mockup.tsx#default".into(),
                },
            },
            "[mokly/build-invalid] JavaScript rendering is unavailable for [mokly-x] sp[redacted]cs/card.mockup.tsx#d[redacted]fault\n",
        ),
    ];
    for (source, expected) in cases {
        assert_eq!(lines(source), expected);
    }
}
