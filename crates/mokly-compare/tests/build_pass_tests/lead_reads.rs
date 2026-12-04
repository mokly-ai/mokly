//! Early head reads keep the same ordered bytes at one sidecar.

use std::cell::RefCell;
use std::sync::{Arc, Mutex};

use mokly_compare::build_comparison::{PassFailure, PassSink};
use mokly_compare::comparison_types::{ViewKey, ViewSink};
use mokly_compare::error::Result;
use mokly_graph::cache::Artifact;
use mokly_graph::workers::{DocumentWorker, RenderWorkers, ThreadWorkers, ValidatedView};
use mokly_html::composition::{ComposeRequest, Composed, Composer};
use mokly_model::review_affected::ReviewSide;
use mokly_test_support::capture::Trace;

use super::engine_support::Fixture;
use super::support::{Progress, prepare_with_workers, run_prepared};
use super::{AFTER, BEFORE};

const VIEWS: [&str; 12] = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "k", "l"];

type Page = (String, Vec<u8>);
type Write = (Option<Page>, Option<Page>);

#[derive(Default)]
struct Pages(RefCell<Vec<Write>>);

impl ViewSink for Pages {
    fn view(
        &self,
        _: ViewKey,
        before: Option<(&str, &Artifact)>,
        after: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        let page = |(route, artifact): (&str, &Artifact)| (route.into(), artifact.bytes.clone());
        self.0
            .borrow_mut()
            .push((before.map(page), after.map(page)));
        Ok(())
    }
}

impl PassSink for Pages {
    fn discard_comparison(&self) -> Result<()> {
        self.0.borrow_mut().retain_mut(|(before, after)| {
            *before = None;
            after.is_some()
        });
        Ok(())
    }
}

struct Renders {
    composer: Arc<dyn Composer>,
    side: ReviewSide,
    calls: Arc<Mutex<Vec<(ReviewSide, String)>>>,
}

impl Composer for Renders {
    fn compose(&self, request: &ComposeRequest<'_>) -> mokly_html::error::Result<Composed> {
        self.calls
            .lock()
            .unwrap()
            .push((self.side, request.entry.metadata.path.clone()));
        self.composer.compose(request)
    }
}

struct SharedSlots(ThreadWorkers);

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

#[test]
fn a_one_worker_pass_leads_and_writes_each_view_without_rendering_it_again() {
    let paths = VIEWS.map(|view| format!("specs/{view}.page.html"));
    let files = paths.each_ref().map(|path| (path.as_str(), BEFORE));
    let fixture = Fixture::new(&files);
    for path in &paths[..3] {
        fixture.edit(path, AFTER);
    }

    let run = |workers: Arc<dyn RenderWorkers>| {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let prepared = prepare_with_workers(&fixture, workers, 1024, |side, composer| {
            Arc::new(Renders {
                composer,
                side,
                calls: calls.clone(),
            })
        });
        let sink = Pages::default();
        let trace = Trace::default();
        let pass = trace
            .in_scope(|| run_prepared(&fixture, &prepared, &sink, &Progress::default()))
            .unwrap();
        assert_eq!(pass.head.documents, 12);
        assert!(pass.comparison.is_ok(), "{:?}", pass.comparison);
        let spans = trace.closed("review.compare-views");
        let mut rendered = calls.lock().unwrap().clone();
        rendered.sort();
        (
            sink.0.into_inner(),
            spans[0].fields["lead_views"].parse::<usize>().unwrap(),
            spans[0].fields["lead_peak_bytes"].parse::<usize>().unwrap(),
            rendered,
        )
    };
    let (writes, lead_views, peak_bytes, rendered) = run(Arc::new(ThreadWorkers::new(1).unwrap()));
    let (ordinary_writes, ordinary_leads, ordinary_peak, ordinary_renders) =
        run(Arc::new(SharedSlots(ThreadWorkers::new(1).unwrap())));

    assert_eq!((ordinary_leads, ordinary_peak), (0, 0));
    assert!(lead_views > 0, "expected the base waiter to lead");
    assert!(
        peak_bytes > 0,
        "expected the lead buffer to hold packed views"
    );
    assert_eq!(writes, ordinary_writes);
    assert_eq!(writes.len(), 12);
    assert_eq!(
        writes
            .iter()
            .map(|(before, after)| (
                before.as_ref().unwrap().0.as_str(),
                after.as_ref().unwrap().0.as_str()
            ))
            .collect::<Vec<_>>(),
        [
            ("a/index.html", "a/index.html"),
            ("b/index.html", "b/index.html"),
            ("c/index.html", "c/index.html"),
            ("d/index.html", "d/index.html"),
            ("e/index.html", "e/index.html"),
            ("f/index.html", "f/index.html"),
            ("g/index.html", "g/index.html"),
            ("h/index.html", "h/index.html"),
            ("i/index.html", "i/index.html"),
            ("j/index.html", "j/index.html"),
            ("k/index.html", "k/index.html"),
            ("l/index.html", "l/index.html"),
        ]
    );
    assert_eq!(
        rendered,
        [
            (ReviewSide::Before, "a".into()),
            (ReviewSide::Before, "b".into()),
            (ReviewSide::Before, "c".into()),
            (ReviewSide::After, "a".into()),
            (ReviewSide::After, "b".into()),
            (ReviewSide::After, "c".into()),
            (ReviewSide::After, "d".into()),
            (ReviewSide::After, "e".into()),
            (ReviewSide::After, "f".into()),
            (ReviewSide::After, "g".into()),
            (ReviewSide::After, "h".into()),
            (ReviewSide::After, "i".into()),
            (ReviewSide::After, "j".into()),
            (ReviewSide::After, "k".into()),
            (ReviewSide::After, "l".into()),
        ]
    );
    assert_eq!(ordinary_renders, rendered);
}

#[test]
fn base_failure_reuses_unadmitted_head_leads_in_the_recovered_output() {
    let bad = BEFORE.replace("<p>Before</p>", "<img src=\"../../missing.svg\">");
    let paths = VIEWS.map(|view| format!("specs/{view}.page.html"));
    let files = paths.each_ref().map(|path| (path.as_str(), bad.as_str()));
    let fixture = Fixture::new(&files);
    for path in &paths {
        fixture.edit(path, AFTER);
    }
    let calls = Arc::new(Mutex::new(Vec::new()));
    let workers = Arc::new(ThreadWorkers::new(1).unwrap());
    let sides = prepare_with_workers(&fixture, workers, 1024, |side, composer| {
        Arc::new(Renders {
            composer,
            side,
            calls: calls.clone(),
        })
    });
    let sink = Pages::default();
    let pass = run_prepared(&fixture, &sides, &sink, &Progress::default()).unwrap();
    assert!(matches!(pass.comparison, Err(PassFailure::Base(_))));
    assert_eq!(pass.head.documents, 12);
    assert_eq!(
        sink.0
            .into_inner()
            .into_iter()
            .map(|(before, after)| (before, after.unwrap().0))
            .collect::<Vec<_>>(),
        VIEWS.map(|view| (None, format!("{view}/index.html")))
    );
    let renders = calls.lock().unwrap();
    assert_eq!(
        VIEWS[8..]
            .iter()
            .map(|view| renders
                .iter()
                .filter(|(side, path)| *side == ReviewSide::After && path == view)
                .count())
            .collect::<Vec<_>>(),
        [1, 1, 1, 1]
    );
}
