//! Prepared sessions drive ordered output and recover from a historical view failure.

use std::cell::{Cell, RefCell};
use std::sync::{Arc, Mutex};

use mokly_catalogue::working_tree::WorkingTree;
use mokly_compare::build_comparison::{CompletedPass, PassInput, PassSink};
use mokly_compare::comparison::Engine;
use mokly_compare::comparison_steps::{Step, Steps};
use mokly_compare::comparison_types::{Comparison, ComparisonRequest, ViewKey, ViewSink};
use mokly_compare::error::{Error, Result};
use mokly_compare::moves::Detector;
use mokly_compare::source_failures::SourceFailures;
use mokly_css::parsed_cache::MemoryParsedCss;
use mokly_graph::cache::{Artifact, MemoryCache};
use mokly_graph::error::GraphError;
use mokly_graph::session::Session;
use mokly_graph::types::RenderGeneration;
use mokly_graph::workers::ThreadWorkers;
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review_affected::ReviewSide;
use mokly_source_interface::tree::SourceTree;
use mokly_test_support::capture::Trace;

#[expect(dead_code, reason = "the shared fixture has separate capture helpers")]
mod engine_support;
use engine_support::{Fixture, prepared_graph, runner};

const BEFORE: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>Before</p></body></html>";
const AFTER: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>After</p></body></html>";

#[derive(Default)]
struct Writes {
    routes: RefCell<Vec<Routes>>,
    shared: Cell<usize>,
    equal: Cell<usize>,
}

type Routes = (Option<String>, Option<String>);

#[derive(Default)]
struct Progress(Mutex<Vec<Step>>);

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

struct RenderProbe {
    composer: Arc<dyn Composer>,
    side: ReviewSide,
    renders: Arc<Mutex<Vec<ReviewSide>>>,
}

impl Composer for RenderProbe {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        self.renders.lock().unwrap().push(self.side);
        self.composer.compose(request)
    }
}

fn prepare(fixture: &Fixture) -> [Session; 2] {
    prepare_with_composers(fixture, |_, composer| composer)
}

fn prepare_with_composers(
    fixture: &Fixture,
    wrap: impl Fn(ReviewSide, Arc<dyn Composer>) -> Arc<dyn Composer>,
) -> [Session; 2] {
    let cache = Arc::new(MemoryCache::new(4 * 1024 * 1024, 0));
    let workers = Arc::new(ThreadWorkers::new(1).unwrap());
    let prepare = |side, tree: Arc<dyn SourceTree>| {
        let (mut graph, config, catalogue) = prepared_graph(
            fixture.directory.path(),
            tree,
            cache.clone(),
            workers.clone(),
        )
        .unwrap();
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

fn run_prepared(
    fixture: &Fixture,
    [before, after]: &[Session; 2],
    sink: &Writes,
    steps: &Progress,
) -> std::result::Result<CompletedPass, GraphError> {
    let engine = Engine {
        moves: Arc::new(Detector),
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

fn run(
    fixture: &Fixture,
    sink: &Writes,
    steps: &Progress,
) -> std::result::Result<CompletedPass, GraphError> {
    run_prepared(fixture, &prepare(fixture), sink, steps)
}

#[test]
fn the_comparison_pass_delivers_unpaired_before_views_after_the_stream() {
    let fixture = Fixture::new(&[("specs/a.page.html", BEFORE), ("specs/z.page.html", BEFORE)]);
    fixture.edit("specs/a.page.html", AFTER);
    fixture.remove("specs/z.page.html");
    fixture.edit(
        "specs/z.screen.html",
        "---\ntitle: Current\n---\n<p>Screen</p>",
    );
    let sink = Writes::default();
    let steps = Progress::default();
    let pass = run(&fixture, &sink, &steps).unwrap();
    assert_eq!(*steps.0.lock().unwrap(), [Step::Rendering, Step::Comparing]);
    assert!(pass.comparison.unwrap().snapshot.removed_entries.is_empty());
    let writes = sink.routes.into_inner();
    assert_eq!(writes.len(), pass.head.documents + 1);
    assert!(pass.head.documents >= 2);
    assert_eq!(
        writes[0],
        (Some("a/index.html".into()), Some("a/index.html".into()))
    );
    assert!(writes[1..writes.len() - 1].iter().all(|(before, after)| {
        before.is_none() && after.as_ref().is_some_and(|route| route.starts_with("z/"))
    }));
    assert_eq!(writes.last().unwrap(), &(Some("z/index.html".into()), None));
}

#[test]
fn a_failed_base_view_discards_before_writes_and_completes_the_head() {
    let bad = BEFORE.replace("<p>Before</p>", "<img src=\"../../missing.svg\">");
    let fixture = Fixture::new(&[("specs/a.page.html", BEFORE), ("specs/z.page.html", &bad)]);
    fixture.edit("specs/a.page.html", AFTER);
    fixture.edit("specs/z.page.html", AFTER);
    let sink = Writes::default();
    let steps = Progress::default();
    let pass = run(&fixture, &sink, &steps).unwrap();
    assert_eq!(*steps.0.lock().unwrap(), [Step::Rendering]);
    assert_eq!(pass.head.documents, 2);
    assert!(
        matches!(pass.comparison, Err(mokly_compare::build_comparison::PassFailure::Base(error)) if error.to_string().contains("missing.svg"))
    );
    let writes = sink.routes.into_inner();
    assert_eq!(
        writes,
        [
            (None, Some("a/index.html".into())),
            (None, Some("z/index.html".into()))
        ]
    );
}

#[test]
fn an_equal_key_pair_uses_the_same_composition_in_both_sides() {
    let fixture = Fixture::new(&[("specs/a.page.html", BEFORE)]);
    let sink = Writes::default();
    let pass = run(&fixture, &sink, &Progress::default()).unwrap();
    assert_eq!(pass.head.documents, 1);
    assert_eq!(pass.comparison.unwrap().counts.changes, 0);
    assert_eq!(sink.shared.get(), 1);
}

#[test]
fn an_equal_key_pair_renders_the_head_and_reads_the_base_from_cache() {
    let fixture = Fixture::new(&[("specs/a.page.html", BEFORE)]);
    let renders = Arc::new(Mutex::new(Vec::new()));
    let sides = prepare_with_composers(&fixture, |side, composer| {
        Arc::new(RenderProbe {
            composer,
            side,
            renders: renders.clone(),
        })
    });
    let route = "a/index.html";
    assert_eq!(sides[0].plans()[route].key, sides[1].plans()[route].key);

    let sink = Writes::default();
    let trace = Trace::default();
    let pass = trace.in_scope(|| run_prepared(&fixture, &sides, &sink, &Progress::default()));
    assert_eq!(pass.unwrap().comparison.unwrap().counts.changes, 0);
    assert_eq!(*renders.lock().unwrap(), [ReviewSide::After]);
    let reads = trace.closed("render.document");
    let cache_hits: Vec<_> = reads
        .iter()
        .map(|read| read.fields["cache_hit"].as_str())
        .collect();
    assert_eq!(cache_hits, ["false", "true"]);
}

#[test]
fn the_pass_admits_equal_documents_with_different_render_keys() {
    let fixture = Fixture::new(&[("specs/a.page.html", BEFORE)]);
    fixture.edit(
        "specs/a.page.html",
        &BEFORE.replace("<p>Before</p>", "<P>Before</P>"),
    );
    let sides = prepare(&fixture);
    let route = "a/index.html";
    assert_ne!(sides[0].plans()[route].key, sides[1].plans()[route].key);

    let sink = Writes::default();
    let trace = Trace::default();
    let pass = trace.in_scope(|| run_prepared(&fixture, &sides, &sink, &Progress::default()));
    assert_eq!(pass.unwrap().comparison.unwrap().counts.changes, 0);
    assert_eq!(sink.equal.get(), 1);
    assert_eq!(
        trace.closed("review.compare-views")[0].fields["admitted_views"],
        "1"
    );
}

#[test]
fn the_pass_reports_all_head_failures_when_the_base_also_fails() {
    let bad =
        |file: &str| BEFORE.replace("<p>Before</p>", &format!("<img src=\"../../{file}.svg\">"));
    let fixture = Fixture::new(&[
        ("specs/a.page.html", &bad("base")),
        ("specs/z.page.html", BEFORE),
    ]);
    fixture.edit("specs/a.page.html", &bad("head-a"));
    fixture.edit("specs/z.page.html", &bad("head-z"));
    let sink = Writes::default();
    let result = run(&fixture, &sink, &Progress::default());
    assert!(
        matches!(result, Err(GraphError::Attempt { failures, .. }) if
            failures.len() == 2 && failures[0].to_string().contains("head-a.svg") && failures[1].to_string().contains("head-z.svg")
        )
    );
    assert!(sink.routes.borrow().is_empty());
}
