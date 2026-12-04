//! Prepared sessions drive ordered output and recover from a historical view failure.

use std::sync::{Arc, Mutex};

use mokly_compare::comparison_steps::Step;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGeneration;
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review_affected::ReviewSide;
use mokly_test_support::capture::Trace;

#[expect(dead_code, reason = "the shared fixture has separate capture helpers")]
mod engine_support;
#[path = "build_pass_tests/support.rs"]
mod support;
use engine_support::Fixture;
use support::{Progress, Writes, prepare, prepare_with_composers, run, run_prepared};

const BEFORE: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>Before</p></body></html>";
const AFTER: &str =
    "---\ntitle: Page\n---\n<!doctype html><html><head></head><body><p>After</p></body></html>";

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

#[path = "build_pass_tests/cache_sides.rs"]
mod cache_sides;
#[path = "build_pass_tests/closing_validation.rs"]
mod closing_validation;
#[path = "build_pass_tests/lead_reads.rs"]
mod lead_reads;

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
fn a_move_keeps_shared_renders_out_of_the_one_tree_count() {
    let fixture = Fixture::new(&[
        ("specs/stable.page.html", BEFORE),
        (
            "specs/old.screen.html",
            "---\ntitle: Move\n---\n<p>Move</p>",
        ),
    ]);
    fixture.relocate("specs/old.screen.html", "specs/moved.screen.html");
    fixture.edit(
        "specs/moved.screen.html",
        "---\ntitle: Move\nmovedFrom: old\n---\n<p>Move</p>",
    );
    let sides = prepare(&fixture);
    let route = "stable/index.html";
    assert_eq!(sides[0].plans()[route].key, sides[1].plans()[route].key);

    let sink = Writes::default();
    let trace = Trace::default();
    let pass = trace.in_scope(|| run_prepared(&fixture, &sides, &sink, &Progress::default()));
    assert_eq!(pass.unwrap().comparison.unwrap().counts.moved, 1);
    assert_eq!(sink.shared.get(), 1);
    assert_eq!(
        trace.closed("review.compare-views")[0].fields["admitted_views"],
        "0"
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
