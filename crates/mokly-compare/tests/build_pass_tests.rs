//! Prepared sessions drive ordered output and recover from a historical view failure.

use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};

use mokly_compare::comparison_steps::Step;
use mokly_css::paths;
use mokly_graph::error::GraphError;
use mokly_graph::types::RenderGeneration;
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::evidence::{EvidenceOwner, RuleEvidence, RuleStatus};
use mokly_model::namespace;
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

#[test]
fn a_build_pass_keeps_rule_records_only_in_the_classification() {
    let fixture = Fixture::new(&[
        (
            "mokly.config.json",
            "{\"stylesheets\":[{\"match\":\"**\",\"stylesheets\":[\"style.css\"]}]}",
        ),
        ("style.css", ".special{color:red}"),
        (
            "specs/icon.component.html",
            "---\ntitle: Icon\nelement: ui-icon\npropSchema: {type: object, additionalProperties: false, required: [on], properties: {on: {type: boolean}}}\nprops: {on: false}\nvariants: [{slug: on, title: On, props: {on: true}}]\n---\n<span>Icon</span><p mokly-if=\"$on\" class=\"special\">On</p>",
        ),
    ]);
    fixture.edit("style.css", ".special{color:blue}");
    let pass = run(&fixture, &Writes::default(), &Progress::default()).unwrap();
    let result = pass.comparison.unwrap();

    let stylesheet = namespace::generated(&paths::route("styles", "style.css"));
    let excluded = [RuleEvidence {
        stylesheet: stylesheet.clone(),
        selector: String::new(),
        status: RuleStatus::Excluded,
        owner: EvidenceOwner::Entry,
    }];
    let matched = [RuleEvidence {
        stylesheet,
        selector: ".special".into(),
        status: RuleStatus::Matched,
        owner: EvidenceOwner::Component {
            path: "icon".into(),
        },
    }];
    let classified: BTreeMap<_, Vec<_>> = result
        .entries
        .iter()
        .map(|entry| {
            let documents = entry.documents.iter();
            let records = documents.map(|document| document.evidence.rules.as_slice());
            (entry.path.as_str(), records.collect())
        })
        .collect();
    assert_eq!(
        classified,
        BTreeMap::from([
            ("icon", vec![&excluded[..]; 2]),
            ("icon/on", vec![&matched[..]; 2]),
        ])
    );

    let reviewed: Vec<_> = result
        .review
        .entries
        .iter()
        .flat_map(|entry| {
            let variants = entry.variants.iter().flatten();
            let parent = Some(entry.path.as_str());
            std::iter::once((None, entry)).chain(variants.map(move |variant| (parent, variant)))
        })
        .flat_map(|(parent, entry)| {
            let views = entry.views.iter();
            views.map(move |view| (parent, entry.path.as_str(), view.rules.as_slice()))
        })
        .collect();
    let none: &[RuleEvidence] = &[];
    assert_eq!(
        reviewed,
        [
            (None, "icon", none),
            (None, "icon", none),
            (Some("icon"), "icon/on", none),
            (Some("icon"), "icon/on", none),
        ]
    );
}

#[path = "build_pass_tests/token_tests.rs"]
mod token_tests;
