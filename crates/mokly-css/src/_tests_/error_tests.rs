//! Each stylesheet failure with a catalogued text gives it as a diagnostic.

use std::sync::Arc;

use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use mokly_source_interface::read_states::ReadStates;
use unimock::Unimock;

use crate::compile_lookups::CompileLookups;
use crate::error::{AssetFailure, CssError, InternalError, TransformFailure};
use crate::watch_inputs::WatchInputs;

/// The code and the text of a diagnostic.
type Catalogued = Option<(RuntimeCode, &'static str)>;

/// One failure of each kind, with its diagnostic and whether a file can repair it.
fn failures() -> [(CssError, Catalogued, bool); 9] {
    let words = |text: &str| MessageText::new().input(text);
    let runtime = |code| CssError::Runtime {
        source: RuntimeDiagnostic {
            code,
            message: words("plugin failed"),
        },
    };
    let (stylesheet, specifier) = ("app/style.css", "./gone.css");
    [
        (
            CssError::RootRoute {
                path: "my cards/a.tsx".into(),
            },
            Some((
                RuntimeCode::Build,
                "cannot deliver imported CSS for my cards/a.tsx: the module path is not URL-safe; rename its file or directories (an entry path override does not change stylesheet routes)",
            )),
            false,
        ),
        (
            CssError::Import {
                stylesheet: stylesheet.into(),
                specifier: specifier.into(),
            },
            Some((
                RuntimeCode::Build,
                "could not resolve CSS @import in app/style.css: ./gone.css; use an existing stylesheet inside repoRoot",
            )),
            true,
        ),
        (
            CssError::WorkspaceImport {
                stylesheet: stylesheet.into(),
                specifier: specifier.into(),
                package: "theme".into(),
            },
            Some((
                RuntimeCode::Build,
                "could not resolve CSS @import in app/style.css: ./gone.css; set moduleResolution.sourcePackages for theme",
            )),
            true,
        ),
        (
            CssError::Asset {
                message: words("missing asset"),
                kind: AssetFailure::File,
            },
            Some((RuntimeCode::Build, "missing asset")),
            true,
        ),
        (
            CssError::Transform {
                message: words("bad syntax"),
                kind: TransformFailure::Syntax,
            },
            Some((RuntimeCode::Build, "bad syntax")),
            true,
        ),
        (
            runtime(RuntimeCode::Build),
            Some((RuntimeCode::Build, "plugin failed")),
            true,
        ),
        (
            runtime(RuntimeCode::Timeout),
            Some((RuntimeCode::Timeout, "plugin failed")),
            false,
        ),
        (
            CssError::PostcssUnavailable {
                module: "postcss.mjs".into(),
            },
            None,
            false,
        ),
        (
            CssError::Internal(InternalError::Provider {
                source: "no answer".into(),
            }),
            None,
            false,
        ),
    ]
}

/// The same failure with the files that can repair it.
fn with_files(source: CssError) -> CssError {
    CssError::Repairable {
        source: Box::new(source),
        lookups: Box::new(CompileLookups {
            inputs: WatchInputs::default(),
            reported: Default::default(),
            reads: Arc::new(ReadStates::new(Arc::new(Unimock::new(())))),
        }),
    }
}

#[test]
fn each_failure_gives_its_catalogued_text_without_the_crate_tag() {
    for (error, expected, _) in failures() {
        let text = error.to_string();
        let check = |error: &CssError| {
            let diagnostic = error.diagnostic();
            assert_eq!(
                diagnostic
                    .as_ref()
                    .map(|found| (found.code, found.message.joined()))
                    .as_ref()
                    .map(|(code, message)| (*code, message.as_str())),
                expected,
                "{text}"
            );
            assert_eq!(error.to_string(), text);
        };
        check(&error);
        check(&with_files(error));
    }
}

#[test]
fn a_file_repairs_only_a_failure_that_the_stylesheets_cause() {
    for (error, _, repairable) in failures() {
        assert_eq!(error.repairable(), repairable, "{error}");
        assert!(error.lookups().is_none(), "{error}");
        let error = with_files(error);
        assert!(!error.repairable(), "{error}");
        assert!(error.lookups().is_some(), "{error}");
    }
}
