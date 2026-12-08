//! A head-only build opens its stage before the head pass and settles after it.

use std::path::Path;
use std::sync::{Arc, Mutex};

use mokly_catalogue::config::ConfigLoaderMock;
use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_catalogue::error::CatalogueError;
use mokly_catalogue::preparation::CatalogueBuilderMock;
use mokly_compare::base_render::ChangesServiceMock;
use mokly_compare::error::Error;
use mokly_graph::types::{
    GraphFactoryMock, RenderGeneration, RenderGenerationMock, RenderGraph, RenderGraphMock,
    RenderSummary,
};
use mokly_static::stage_writer::StageWriter;
use mokly_static::transaction;
use unimock::{Clause, MockFn, Unimock, matching};

use crate::build::{
    BuildChanges, BuildError, BuildService, CatalogueBuild, PassSide, PassStage, PreparedBuild,
};
use crate::cancellation::BuildCancellation;
use crate::static_build::stage_support::open_stage;

use super::{config, options, prepared};

type Events = Arc<Mutex<Vec<&'static str>>>;

fn record(events: &Events, event: &'static str) {
    events.lock().unwrap().push(event);
}

/// Records each stage open and gives the pass a private stage over mocked files.
struct RecordingStage(Events);

impl PassStage for RecordingStage {
    fn open(&mut self, _: &dyn RenderGeneration) -> Result<StageWriter, BuildError> {
        record(&self.0, "stage");
        open_stage(Arc::new(Active)).map_err(|source| BuildError::Static { source })
    }
}

struct Active;

impl transaction::Cancellation for Active {
    fn requested(&self) -> bool {
        false
    }
}

fn counted_warning() -> Warning {
    Warning {
        code: "html-unused-props",
        subject: WarningSubject::Entry("home".into()),
        message: "unused".into(),
    }
}

/// The head capture of a build before the head-only pass, recorded when it runs.
fn captured(events: &Events) -> impl Clause {
    let events = events.clone();
    ChangesServiceMock::capture_head
        .each_call(matching!(_))
        .answers_arc(Arc::new(move |_, head| {
            record(&events, "capture-head");
            Ok(head)
        }))
}

/// A head pass whose summary holds two documents and these warnings.
fn head_pass(events: &Events, warnings: Vec<Warning>) -> impl Clause {
    let events = events.clone();
    ChangesServiceMock::head_pass
        .some_call(matching!(_, _))
        .answers_arc(Arc::new(move |_, _, _| {
            record(&events, "head-pass");
            Ok(RenderSummary {
                documents: 2,
                warnings: warnings.clone(),
                ..Default::default()
            })
        }))
}

/// A build over a mocked head generation, which also answers the full render
/// that follows a head capture.
fn build(changes: Unimock) -> (CatalogueBuild, Vec<Unimock>) {
    let generation = Unimock::new(
        RenderGenerationMock::render_all
            .each_call(matching!())
            .answers(&|_| Ok(RenderSummary::default())),
    );
    let head: Arc<dyn RenderGeneration> = Arc::new(generation.clone());
    let graph = Unimock::new(
        RenderGraphMock::prepare
            .next_call(matching!(_, _, _))
            .returns(Ok(head)),
    );
    let render_graph: Arc<dyn RenderGraph> = Arc::new(graph.clone());
    let service = CatalogueBuild {
        changes: Arc::new(changes),
        inputs: None,
        cancellation: Arc::new(BuildCancellation::new(Arc::new(Unimock::new(())))),
        config: Arc::new(Unimock::new(
            ConfigLoaderMock::load
                .next_call(matching!(_, _))
                .returns(Ok(config())),
        )),
        catalogue: Arc::new(Unimock::new(
            CatalogueBuilderMock::prepare
                .next_call(matching!(_, _))
                .returns(Ok(prepared(Vec::new()))),
        )),
        graphs: Arc::new(Unimock::new(
            GraphFactoryMock::create
                .next_call(matching!(_))
                .returns(Ok(render_graph)),
        )),
    };
    (service, vec![generation, graph])
}

/// The warnings of a strict failure, or the text of any other outcome.
fn strict_warnings(result: Result<PreparedBuild, BuildError>) -> Result<Vec<Warning>, String> {
    match result {
        Err(BuildError::Strict { warnings }) => Ok(warnings),
        Err(error) => Err(error.to_string()),
        Ok(_) => Err("the build succeeded".into()),
    }
}

#[test]
fn a_strict_no_changes_build_opens_the_stage_before_the_head_pass_and_fails_after_it() {
    let events = Events::default();
    let (service, _guards) = build(Unimock::new((
        captured(&events),
        head_pass(&events, vec![counted_warning()]),
    )));
    let mut options = options();
    options.strict = true;
    let mut stage = RecordingStage(events.clone());

    let result = service.prepare(Path::new("/repo"), &options, Some(&mut stage));
    assert_eq!(*events.lock().unwrap(), ["stage", "head-pass"]);
    assert_eq!(strict_warnings(result), Ok(vec![counted_warning()]));
}

#[test]
fn an_unavailable_base_runs_the_head_pass_in_the_stage_and_settles_unavailable() {
    let preparation = Warning {
        code: "base-conversion",
        subject: WarningSubject::Configuration("mokly.config.json".into()),
        message: "resource \"bad.png\" is unavailable".into(),
    };
    let events = Events::default();
    let failed = events.clone();
    let base_warnings = vec![preparation.clone()];
    let (service, _guards) = build(Unimock::new((
        ChangesServiceMock::prepare_build
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, _, _| {
                record(&failed, "prepare-build");
                Err(Error::Base {
                    commit: "a".repeat(40),
                    scripts_off: false,
                    source: Box::new(Error::Catalogue {
                        source: CatalogueError::Invalid {
                            issues: Vec::new(),
                            warnings: base_warnings.clone(),
                        },
                    }),
                })
            })),
        captured(&events),
        head_pass(&events, Vec::new()),
    )));
    let mut options = options();
    options.no_changes = false;
    options.common.base = Some("fixture-base".into());
    let mut stage = RecordingStage(events.clone());

    let outcome = service
        .prepare(Path::new("/repo"), &options, Some(&mut stage))
        .map(|prepared| {
            let base = match prepared.summary.changes {
                BuildChanges::Unavailable {
                    base_ref,
                    base_commit,
                    ..
                } => Some((base_ref, base_commit)),
                _ => None,
            };
            let side = prepared.views.map(|views| views.side);
            (
                base,
                prepared.summary.documents,
                prepared.summary.warnings,
                side,
            )
        })
        .map_err(|error| error.to_string());
    assert_eq!(
        *events.lock().unwrap(),
        ["prepare-build", "stage", "head-pass"]
    );
    assert_eq!(
        outcome,
        Ok((
            Some(("fixture-base".into(), "a".repeat(40))),
            2,
            vec![preparation],
            Some(PassSide::Head)
        ))
    );
}
