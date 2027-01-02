//! The diagnostic of a render failure gives Mokly's words as fixed parts and
//! each value as an input part.

use std::sync::Arc;

use mokly_css::compile_lookups::CompileLookups;
use mokly_css::error::{CssError, InternalError};
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::error::{GraphError, InternalError as GraphInternalError};
use mokly_model::fixed;
use mokly_model::message_text::{MessagePart, MessageText};
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_sidecar::error::{Error, RemoteCode, RequestCode};
use mokly_sidecar::failed_lookups::FailedLookups;
use mokly_source_interface::read_states::ReadStates;
use unimock::Unimock;

use crate::error::{DependencyFailure, RenderError};

#[test]
fn a_missing_dependency_gives_its_words_fixed_and_its_values_as_input() {
    let error = RenderError::Dependency {
        stylesheet: "styles/app.css".into(),
        plugin: "tailwind".into(),
        path: "theme/tokens.css".into(),
        reason: DependencyFailure::File,
    };
    let diagnostic = error.diagnostic().unwrap();
    assert_eq!(
        diagnostic.message.parts(),
        [
            MessagePart::Fixed(fixed!("PostCSS plugin ")),
            MessagePart::Input("tailwind".into()),
            MessagePart::Fixed(fixed!(" reported a missing dependency for ")),
            MessagePart::Input("styles/app.css".into()),
            MessagePart::Fixed(fixed!(": ")),
            MessagePart::Input("theme/tokens.css".into()),
            MessagePart::Fixed(fixed!("; make it a regular file or correct the plugin")),
        ]
    );
}

/// The files that can repair a failure change none of its text.
#[test]
fn a_repairable_bundle_failure_keeps_its_text() {
    let failure = || RenderError::Sidecar {
        source: Error::Remote {
            code: RemoteCode::Request(RequestCode::BundleFailed),
            message: "app/entry.ts:1:8: Could not resolve \"./gone\"".into(),
            lookups: Some(FailedLookups::from([("app/gone.ts".into(), None)])),
            changed_layouts: Default::default(),
            repository_loads: Default::default(),
        },
    };
    let error = RenderError::Repairable {
        source: Box::new(failure()),
        lookups: Box::new(CompileLookups {
            inputs: WatchInputs::default(),
            reported: Default::default(),
            reads: Arc::new(ReadStates::new(Arc::new(Unimock::new(())))),
        }),
    };
    assert_eq!(error.to_string(), failure().to_string());
    assert!(!error.to_string().contains("app/gone.ts"));
    let messages = [&error, &failure()].map(|error| error.diagnostic().unwrap().message);
    assert_eq!(messages[0].parts(), messages[1].parts());
}

#[test]
fn an_import_failure_gives_its_words_fixed_and_its_values_as_input() {
    let error = RenderError::Css {
        source: CssError::Import {
            stylesheet: "styles/app.css".into(),
            specifier: "./gone.css".into(),
        },
    };
    let diagnostic = error.diagnostic().unwrap();
    assert_eq!(diagnostic.code, RuntimeCode::Build);
    assert_eq!(
        diagnostic.message.parts(),
        [
            MessagePart::LeftOut(Box::new(MessagePart::Fixed(fixed!(
                "[mokly-css/build-invalid] "
            )))),
            MessagePart::Fixed(fixed!("could not resolve CSS @import in ")),
            MessagePart::Input("styles/app.css".into()),
            MessagePart::Fixed(fixed!(": ")),
            MessagePart::Input("./gone.css".into()),
            MessagePart::Fixed(fixed!("; use an existing stylesheet inside repoRoot")),
        ]
    );
}

#[test]
fn the_graph_keeps_the_type_of_an_expected_stylesheet_failure() {
    let graph = |source| RenderError::Css { source }.into_graph();
    let route = graph(CssError::RootRoute {
        path: "my app/s.css".into(),
    });
    let GraphError::Css {
        source: CssError::RootRoute { path },
    } = route
    else {
        panic!("expected the root route failure, got {route:?}");
    };
    assert_eq!(path, "my app/s.css");
    let diagnostic = RuntimeDiagnostic {
        code: RuntimeCode::Timeout,
        message: MessageText::new().input("too slow"),
    };
    let runtime = graph(CssError::Runtime {
        source: diagnostic.clone(),
    });
    let GraphError::Runtime { source } = runtime else {
        panic!("expected the runtime failure, got {runtime:?}");
    };
    assert_eq!(source, diagnostic);
    let internal = graph(CssError::Internal(InternalError::Provider {
        source: "no answer".into(),
    }));
    assert!(
        matches!(
            internal,
            GraphError::Internal(GraphInternalError::Provider { .. })
        ),
        "{internal:?}"
    );
}
