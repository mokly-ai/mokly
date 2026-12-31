//! Shared engine fixtures for the view pass and its staged writes.

use std::cell::{Cell, RefCell};
use std::sync::{Arc, Mutex};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_compare::build_comparison::{CompletedPass, PassInput, PassSink};
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_steps::{Step, Steps};
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ViewKey, ViewSink};
use mokly_compare::error::{Error, Result};
use mokly_compare::move_types::MoveDetector;
use mokly_compare::moves::Detector;
use mokly_compare::source_failures::SourceFailures;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::base_files::BaseFiles;
use mokly_graph::cache::{Artifact, MemoryCache};
use mokly_graph::error::GraphError;
use mokly_graph::session::Session;
use mokly_graph::workers::{DocumentWorker, RenderWorkers, ThreadWorkers, ValidatedView};
use mokly_html::composition::Composer;
use mokly_model::review_affected::ReviewSide;
use mokly_source_interface::tree::SourceTree;

use super::engine_support::{Fixture, prepared_graph, runner};

/// Provisional copies of the before and head routes written to the stage.
#[derive(Default)]
pub(super) struct Writes {
    pub(super) routes: RefCell<Vec<Routes>>,
    pub(super) shared: Cell<usize>,
    pub(super) equal: Cell<usize>,
}

type Routes = (Option<String>, Option<String>);

/// The stages reported by the comparison pass.
#[derive(Default)]
pub(super) struct Progress(pub(super) Mutex<Vec<Step>>);

impl Steps for Progress {
    fn step(&self, step: Step) {
        self.0.lock().unwrap().push(step);
    }
}

struct CleanSources;

impl SourceFailures for CleanSources {
    fn failure(&self) -> Option<Arc<Error>> {
        None
    }
}

/// Use a two-thread view pass with two read permits for each side.
pub(super) struct SharedSlots(pub(super) ThreadWorkers);

impl RenderWorkers for SharedSlots {
    fn comparison_parallelism(&self) -> usize {
        self.0.comparison_parallelism()
    }

    fn capture_parallelism(&self) -> usize {
        4
    }

    fn run(
        &self,
        routes: &[String],
        worker: &dyn DocumentWorker,
    ) -> Vec<mokly_graph::error::Result<ValidatedView>> {
        self.0.run(routes, worker)
    }
}

impl ViewSink for Writes {
    fn view(
        &self,
        _: ViewKey,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if let (Some((_, before)), Some((_, after))) = (before, after) {
            self.shared
                .set(self.shared.get() + usize::from(std::ptr::eq(before, after)));
            self.equal
                .set(self.equal.get() + usize::from(before.bytes == after.bytes));
        }
        self.routes.borrow_mut().push((
            before.map(|(route, _)| route.into()),
            after.map(|(route, _)| route.into()),
        ));
        Ok(())
    }
}

impl PassSink for Writes {
    fn discard_comparison(&self) -> Result<()> {
        self.routes.borrow_mut().retain_mut(|(before, after)| {
            *before = None;
            after.is_some()
        });
        Ok(())
    }
}

/// Prepare the base and head sessions with a shared render cache.
pub(super) fn prepare(fixture: &Fixture) -> [Session; 2] {
    prepare_with_composers(fixture, |_, composer| composer)
}

/// Prepare both sessions and let the caller wrap each side's composer.
pub(super) fn prepare_with_composers(
    fixture: &Fixture,
    wrap: impl Fn(ReviewSide, Arc<dyn Composer>) -> Arc<dyn Composer>,
) -> [Session; 2] {
    let workers = Arc::new(ThreadWorkers::new(1).unwrap());
    prepare_with_workers(fixture, workers, 4 * 1024 * 1024, wrap)
}

pub(super) fn prepare_with_workers(
    fixture: &Fixture,
    workers: Arc<dyn RenderWorkers>,
    cache_bytes: usize,
    wrap: impl Fn(ReviewSide, Arc<dyn Composer>) -> Arc<dyn Composer>,
) -> [Session; 2] {
    let cache = Arc::new(MemoryCache::new(cache_bytes, 0));
    let prepare = |side, tree: Arc<dyn SourceTree>| {
        let (mut graph, config, catalogue) = prepared_graph(
            fixture.directory.path(),
            tree,
            cache.clone(),
            workers.clone(),
        )
        .unwrap();
        if side == ReviewSide::Before {
            graph.cache = graph.cache.for_base(Arc::new(BaseFiles::new(
                graph.tree.clone(),
                config.repo_root.clone(),
                None,
            )));
        }
        graph.composer = wrap(side, graph.composer);
        graph.prepare_session(config, catalogue, None).unwrap()
    };
    [
        prepare(
            ReviewSide::Before,
            fixture.base_tree(runner(), 48 * 1024 * 1024),
        ),
        prepare(ReviewSide::After, Arc::new(WorkingTree)),
    ]
}

/// Compare the two prepared sessions and send their writes to the fixture sink.
pub(super) fn run_prepared(
    fixture: &Fixture,
    sides: &[Session; 2],
    sink: &dyn PassSink,
    steps: &Progress,
) -> std::result::Result<CompletedPass, GraphError> {
    run_with_move_detector(fixture, sides, sink, steps, Arc::new(Detector))
}

pub(super) fn run_with_move_detector(
    fixture: &Fixture,
    [before, after]: &[Session; 2],
    sink: &dyn PassSink,
    steps: &Progress,
    moves: Arc<dyn MoveDetector>,
) -> std::result::Result<CompletedPass, GraphError> {
    let engine = Engine {
        moves,
        css: Arc::new(MemoryParsedCss::new(1024 * 1024)),
    };
    engine.compare_pass(PassInput {
        request: &ComparisonRequest {
            base_ref: "fixture-base".into(),
            base_commit: fixture.commit.to_string(),
            catalogue_identity: "a".repeat(64),
        },
        before,
        after,
        steps,
        sink,
        source_failures: &CleanSources,
    })
}

/// Prepare both sessions and run their comparison pass.
pub(super) fn run(
    fixture: &Fixture,
    sink: &Writes,
    steps: &Progress,
) -> std::result::Result<CompletedPass, GraphError> {
    run_prepared(fixture, &prepare(fixture), sink, steps)
}
