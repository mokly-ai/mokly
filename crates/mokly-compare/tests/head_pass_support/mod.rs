//! Doubles and fixtures of the head-only view pass tests.

use std::fmt;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use mokly_compare::build_head_pass::{HeadPassInput, PassProgress};
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_types::{Comparison, ViewKey, ViewSink};
use mokly_compare::error::{Error, Result};
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_graph::workers::{DocumentWorker, RenderWorkers, ThreadWorkers, ValidatedView};
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review_affected::ReviewSide;
use mokly_model::runtime_diagnostic::RuntimeCode;

use super::engine_support::Fixture;

const PAGE: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>Page</p></body></html>";

/// A page whose read fails, because its image does not exist.
pub(super) fn broken(image: &str) -> String {
    PAGE.replace("<p>Page</p>", &format!("<img src=\"../../{image}.svg\">"))
}

/// Five valid pages, `a` to `e`, in route order.
pub(super) fn five_pages() -> Fixture {
    Fixture::new(&[
        ("specs/a.page.html", PAGE),
        ("specs/b.page.html", PAGE),
        ("specs/c.page.html", PAGE),
        ("specs/d.page.html", PAGE),
        ("specs/e.page.html", PAGE),
    ])
}

/// One composition or one stage write, in the order the pass made them.
#[derive(Clone, Debug, Eq, PartialEq)]
pub(super) enum Event {
    Compose(String),
    Write(String),
}

/// The shared event list of a probe and a sink.
pub(super) type Events = Arc<Mutex<Vec<Event>>>;

/// The entry paths that the pass composed, sorted, with one item for each composition.
pub(super) fn composed(events: &Events) -> Vec<String> {
    let mut paths: Vec<String> = events
        .lock()
        .unwrap()
        .iter()
        .filter_map(|event| match event {
            Event::Compose(path) => Some(path.clone()),
            Event::Write(_) => None,
        })
        .collect();
    paths.sort();
    paths
}

/// The head routes that the pass wrote, also as write events.
#[derive(Default)]
pub(super) struct HeadWrites {
    pub(super) routes: Mutex<Vec<String>>,
    pub(super) events: Events,
}

impl ViewSink for HeadWrites {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if let Some((route, _)) = after {
            self.routes.lock().unwrap().push(route.into());
            self.events.lock().unwrap().push(Event::Write(route.into()));
        }
        Ok(())
    }
}

struct Probe {
    inner: Arc<dyn Composer>,
    events: Events,
}

impl Composer for Probe {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        self.events
            .lock()
            .unwrap()
            .push(Event::Compose(request.entry.metadata.path.clone()));
        self.inner.compose(request)
    }
}

/// Wrap each side's composer, so that every composition records its entry path.
pub(super) fn probe(
    events: &Events,
) -> impl Fn(ReviewSide, Arc<dyn Composer>) -> Arc<dyn Composer> + use<> {
    let events = events.clone();
    move |_, inner| {
        Arc::new(Probe {
            inner,
            events: events.clone(),
        })
    }
}

/// A sink whose write number `fail_at` fails; it records the writes that succeed.
pub(super) struct FailingWrites {
    pub(super) events: Events,
    pub(super) writes: Mutex<usize>,
    pub(super) fail_at: usize,
}

impl ViewSink for FailingWrites {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        if let Some((route, _)) = after {
            let mut writes = self.writes.lock().unwrap();
            *writes += 1;
            if *writes == self.fail_at {
                return Err(Error::ViewOutput {
                    source: Box::new(StageFailure),
                });
            }
            self.events.lock().unwrap().push(Event::Write(route.into()));
        }
        Ok(())
    }
}

#[derive(Debug)]
struct StageFailure;

impl fmt::Display for StageFailure {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> fmt::Result {
        formatter.write_str("stage write failed")
    }
}

impl std::error::Error for StageFailure {}

/// One item for each successful head read that the pass reported.
#[derive(Default)]
pub(super) struct Counts(pub(super) Mutex<Vec<usize>>);

impl PassProgress for Counts {
    fn rendered(&self) {
        self.0.lock().unwrap().push(1);
    }
}

/// Thread workers whose command the test cancels.
pub(super) struct CancelledWorkers {
    pub(super) inner: ThreadWorkers,
    pub(super) cancelled: Arc<AtomicBool>,
}

impl RenderWorkers for CancelledWorkers {
    fn cancelled(&self) -> bool {
        self.cancelled.load(Ordering::Acquire)
    }

    fn comparison_parallelism(&self) -> usize {
        self.inner.comparison_parallelism()
    }

    fn run(
        &self,
        routes: &[String],
        worker: &dyn DocumentWorker,
    ) -> Vec<mokly_graph::error::Result<ValidatedView>> {
        self.inner.run(routes, worker)
    }
}

/// The runtime code of each diagnostic of a failed pass, `None` for another diagnostic.
pub(super) fn runtime_codes(result: &Result<RenderSummary>) -> Vec<Option<RuntimeCode>> {
    let code = |error: &GraphError| match error {
        GraphError::Runtime { source } => Some(source.code),
        _ => None,
    };
    match result {
        Ok(_) => Vec::new(),
        Err(Error::Graph {
            source: GraphError::Attempt { failures, .. },
        }) => failures.iter().map(code).collect(),
        Err(Error::Graph { source }) => vec![code(source)],
        Err(_) => vec![None],
    }
}

/// The production comparison engine.
pub(super) fn engine() -> Engine {
    Engine {
        moves: Arc::new(mokly_compare::moves::Detector),
        css: Arc::new(MemoryParsedCss::new(1024 * 1024)),
    }
}

/// Run the head-only pass of one generation.
pub(super) fn head_pass(
    engine: &Engine,
    head: &dyn RenderGeneration,
    sink: &dyn ViewSink,
    progress: Option<&dyn PassProgress>,
) -> Result<RenderSummary> {
    engine.head_pass(HeadPassInput {
        head,
        sink,
        progress,
    })
}
