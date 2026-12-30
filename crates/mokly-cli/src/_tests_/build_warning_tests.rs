//! Each exit of a build preparation keeps the warnings that it already collected.

use std::path::Path;
use std::sync::Arc;

use mokly_catalogue::config::ConfigLoaderMock;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::preparation::CatalogueBuilderMock;
use mokly_compare::base_render::ChangesServiceMock;
use mokly_compare::error::Error;
use mokly_graph::error::{GraphError, InternalError};
use mokly_graph::types::{
    GraphFactoryMock, RenderGeneration, RenderGenerationMock, RenderGraph, RenderGraphMock,
    RenderSummary,
};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_static::error;
use mokly_static::fingerprint::{InputTree, InputTreeMock};
use unimock::{Clause, MockFn, Unimock, matching};

use crate::build::{BuildError, BuildService, CatalogueBuild};
use crate::build_attempt::BuildAttempt;
use crate::cancellation::BuildCancellation;

use super::build_tests::{capture_head, config, options, prepared};

const CHANGED: &str = "/repo/specs/home.screen.html";

fn warning(name: &str) -> Warning {
    Warning {
        code: "unused",
        subject: WarningSubject::Entry(name.into()),
        message: MessageText::from(fixed!("unused prop")),
    }
}

fn conversion() -> Warning {
    Warning {
        code: "base-conversion",
        ..warning("base")
    }
}

fn base(source: Error) -> Error {
    Error::Base {
        commit: "a".repeat(40),
        scripts_off: false,
        source: Box::new(source),
    }
}

/// A base selection that gives the warning `selection` and then fails.
fn selection(failure: impl Fn() -> Error + Send + Sync + 'static) -> impl Clause {
    ChangesServiceMock::prepare_build
        .next_call(matching!(_, _))
        .answers_arc(Arc::new(move |_, _, warnings| {
            warnings.push(warning("selection"));
            Err(failure())
        }))
}

fn inputs(capture: error::Result<()>, verify: Option<error::Result<()>>) -> Arc<dyn InputTree> {
    let capture = InputTreeMock::capture
        .next_call(matching!(_, _, _, _))
        .returns(capture);
    Arc::new(match verify {
        None => Unimock::new(capture),
        Some(verify) => Unimock::new((
            capture,
            InputTreeMock::verify.next_call(matching!()).returns(verify),
        )),
    })
}

fn changed() -> error::Result<()> {
    Err(error::Error::InputsChanged {
        path: CHANGED.into(),
    })
}

/// Prepare a catalogue that gives the warning `head`. A graph that a test lets read its
/// catalogue adds the warning `graph`.
fn prepare(
    generation: Unimock,
    changes: Unimock,
    inputs: Option<Arc<dyn InputTree>>,
) -> BuildAttempt {
    let generation: Arc<dyn RenderGeneration> = Arc::new(generation);
    let graph: Arc<dyn RenderGraph> = Arc::new(Unimock::new(
        RenderGraphMock::prepare
            .next_call(matching!(_, _, _))
            .returns(Ok(generation)),
    ));
    let service = CatalogueBuild {
        inputs,
        cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        changes: Arc::new(changes),
        graphs: Arc::new(Unimock::new(
            GraphFactoryMock::create
                .next_call(matching!(_))
                .returns(Ok(graph)),
        )),
        config: Arc::new(Unimock::new(
            ConfigLoaderMock::load
                .next_call(matching!(_, _))
                .returns(Ok(config())),
        )),
        catalogue: Arc::new(Unimock::new(
            CatalogueBuilderMock::prepare
                .next_call(matching!(_, _))
                .returns(Ok(prepared(vec![warning("head")]))),
        )),
    };
    let mut options = options();
    options.no_changes = false;
    service.prepare(Path::new("/repo"), &options, None)
}

fn catalogue() -> impl Clause {
    RenderGenerationMock::catalogue
        .each_call(matching!())
        .returns(prepared(vec![warning("graph")]))
}

fn rendered() -> Unimock {
    Unimock::new((
        catalogue(),
        RenderGenerationMock::render_all
            .next_call(matching!())
            .returns(Ok(RenderSummary::default())),
    ))
}

#[test]
fn a_changed_base_input_keeps_the_head_and_base_selection_warnings() {
    let attempt = prepare(
        rendered(),
        Unimock::new(selection(|| {
            base(Error::Graph {
                source: GraphError::InputsChanged {
                    path: CHANGED.into(),
                },
            })
        })),
        Some(inputs(Ok(()), None)),
    );
    assert_eq!(
        attempt.warnings,
        [warning("graph"), warning("head"), warning("selection")]
    );
    assert!(matches!(
        attempt.outcome,
        Err(BuildError::Static { source: error::Error::InputsChanged { path } })
            if path == Path::new(CHANGED)
    ));
}

#[test]
fn a_failed_input_check_keeps_the_warnings_of_the_failed_base() {
    let attempt = prepare(
        rendered(),
        Unimock::new((
            selection(|| {
                base(Error::Catalogue {
                    source: CatalogueError::Invalid {
                        issues: Vec::new(),
                        warnings: vec![conversion()],
                    },
                })
            }),
            capture_head(),
        )),
        Some(inputs(Ok(()), Some(changed()))),
    );
    assert_eq!(
        attempt.warnings,
        [
            conversion(),
            warning("graph"),
            warning("head"),
            warning("selection")
        ]
    );
    assert!(matches!(
        attempt.outcome,
        Err(BuildError::Static {
            source: error::Error::InputsChanged { .. }
        })
    ));
}

#[test]
fn a_failed_input_capture_keeps_the_catalogue_and_graph_warnings() {
    let attempt = prepare(
        Unimock::new(catalogue()),
        Unimock::new(()),
        Some(inputs(changed(), None)),
    );
    assert_eq!(attempt.warnings, [warning("graph"), warning("head")]);
    assert!(matches!(
        attempt.outcome,
        Err(BuildError::Static {
            source: error::Error::InputsChanged { .. }
        })
    ));
}

#[test]
fn a_head_render_failure_keeps_the_base_selection_warnings() {
    let attempt = prepare(
        Unimock::new(
            RenderGenerationMock::render_all
                .next_call(matching!())
                .returns(Err(GraphError::Internal(
                    InternalError::ViewValidationStopped,
                ))),
        ),
        Unimock::new(selection(|| Error::UnsupportedManager)),
        None,
    );
    assert_eq!(attempt.warnings, [warning("head"), warning("selection")]);
    assert!(matches!(
        attempt.outcome,
        Err(BuildError::Rendering { source, warnings })
            if matches!(*source, GraphError::Internal(InternalError::ViewValidationStopped)) && warnings.is_empty()
    ));
}

#[test]
fn a_panic_keeps_the_warnings_that_came_before_it() {
    let attempt = prepare(
        Unimock::new(()),
        Unimock::new(selection(|| panic!("the base selection panicked"))),
        None,
    );
    assert_eq!(attempt.warnings, [warning("head"), warning("selection")]);
    assert!(matches!(attempt.outcome, Err(BuildError::Rendering { .. })));
}
