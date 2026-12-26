//! The lookups of a failed import reach Serve through each adapter that can report it.

use std::collections::BTreeSet;
use std::sync::Arc;

use mokly_catalogue::error::{CatalogueError, InternalError};
use mokly_cli::build::BuildError;
use mokly_css::error::CssError;
use mokly_css::import_lookups::ImportLookups;
use mokly_css::watch_inputs::WatchInputs;
use mokly_graph::error::{self, GraphError};
use mokly_render::error::RenderError;
use mokly_source_interface::read_states::ReadStates;
use unimock::Unimock;

use super::of;

fn missing_import(package: Option<&str>) -> CssError {
    let (stylesheet, specifier) = ("app/style.css".into(), "./new/gone.css".into());
    let error = match package {
        Some(package) => CssError::WorkspaceImport {
            stylesheet,
            specifier,
            package: package.into(),
            lookups: None,
        },
        None => CssError::Import {
            stylesheet,
            specifier,
            lookups: None,
        },
    };
    error.with_lookups(ImportLookups {
        inputs: WatchInputs {
            files: BTreeSet::from(["app/new/gone.css".into()]),
            ..WatchInputs::default()
        },
        reads: Arc::new(ReadStates::new(Arc::new(Unimock::new(())))),
    })
}

fn attempt(failure: GraphError) -> BuildError {
    BuildError::Rendering {
        source: Box::new(GraphError::Attempt {
            failures: vec![failure],
            warnings: Vec::new(),
        }),
        warnings: Vec::new(),
    }
}

fn adapter(source: CssError) -> Box<RenderError> {
    Box::new(RenderError::Css { source })
}

#[test]
fn a_failed_import_keeps_its_lookups_in_every_preparation_failure() {
    for (case, error) in [
        (
            "a configured stylesheet",
            attempt(GraphError::Css {
                source: missing_import(None),
            }),
        ),
        (
            "a stylesheet that the render environment reads",
            attempt(GraphError::Internal(error::InternalError::Provider {
                source: adapter(missing_import(None)),
            })),
        ),
        (
            "a stylesheet that a module imports",
            BuildError::Catalogue {
                source: CatalogueError::Internal(InternalError::Provider {
                    source: adapter(missing_import(Some("theme"))),
                }),
            },
        ),
    ] {
        let files = of(&error).map(|lookups| lookups.inputs.files.clone());
        assert_eq!(
            files,
            Some(BTreeSet::from(["app/new/gone.css".into()])),
            "{case}"
        );
    }
}
