//! Parallel resource reads preserve route priority in the capture budget.

use std::mem;
use std::path::Path;
use std::sync::{Arc, Mutex, mpsc};
use std::thread;

use mokly_graph::capture_window::CaptureConsumer;
use mokly_graph::closure::GeneratedResourcesMock;
use mokly_graph::error::{GraphError, Result};
use mokly_graph::stylesheet_text::KeptStylesheet;
use mokly_graph::types::RenderGenerationMock;
use mokly_graph::workers::{RenderWorkers, ThreadWorkers};
use unimock::{MockFn, Unimock, matching};

use crate::capture_weight::Budget;

use super::{Content, EncodedResource, capture};

const FIRST: &str = "styles/a.css";
const SECOND: &str = "styles/b.css";
const THIRD: &str = "styles/c.css";

#[test]
fn capture_shares_the_kept_stylesheet_buffer_and_digest_without_a_resource_read() {
    let encoded = Arc::from(
        b"\x78\x01\x2b\xa8\x4e\xce\xcf\xc9\x2f\xb2\x2a\x4a\x4d\xa9\x05\x00\x20\xcd\x04\xfd"
            .as_slice(),
    );
    let digest = "a746c5fae9f9c946fd3013bac516fc90f1e563605da4756d2e21640eb64f17ae";
    let capture_with_budget = |bytes_short: usize| {
        let route = FIRST.to_owned();
        // Charge the slot, route, resource, 64-byte digest and 20-byte compressed stylesheet.
        let full_charge = 256 + route.capacity() + mem::size_of::<EncodedResource>() + 64 + 20;
        let source = Unimock::new((
            RenderGenerationMock::resource_routes
                .some_call(matching!())
                .returns(vec![route]),
            RenderGenerationMock::kept_stylesheet
                .some_call(matching!((route) if *route == FIRST))
                .returns(Some(KeptStylesheet {
                    digest: digest.into(),
                    encoded: Arc::clone(&encoded),
                })),
        ));
        capture(
            &source,
            &mut Budget::new(full_charge - bytes_short),
            &mut |_| {},
        )
        .unwrap()
    };

    let resources = capture_with_budget(0);
    let resource = &resources[FIRST];
    assert_eq!(resource.digest.as_deref(), Some(digest));
    assert!(
        matches!(&resource.content, Content::Style(Some(bytes)) if Arc::ptr_eq(bytes, &encoded)),
        "the capture must retain the generation's compressed buffer"
    );

    assert!(capture_with_budget(1).is_empty());
}

#[test]
fn later_stylesheet_completion_keeps_the_first_route_in_the_budget() {
    let mut first = String::with_capacity(512);
    first.push_str(FIRST);
    let mut budget = Budget::new(256 + first.capacity() + mem::size_of::<EncodedResource>());
    let fixture = Fixture::new(vec![first, SECOND.into()], |route| {
        Ok((route == SECOND).then(|| b"p { color: red; }".to_vec()))
    });
    let mut reclaimed = Vec::new();
    let resources = capture(&fixture.source, &mut budget, &mut |remaining| {
        reclaimed.push(remaining);
    })
    .unwrap();
    assert_eq!(
        resources.keys().map(String::as_str).collect::<Vec<_>>(),
        [FIRST]
    );
    assert!(resources[FIRST].retains_bytes());
    assert_eq!(resources[FIRST].read(), None);
    assert_eq!(reclaimed, [0]);
    fixture.assert_overlap();
}

#[test]
fn later_stylesheet_failure_returns_the_first_route_error_and_stops_admission() {
    let fixture = Fixture::new([FIRST, SECOND, THIRD].map(str::to_owned).into(), |route| {
        Err(GraphError::InputsChanged { path: route.into() })
    });
    let result = capture(&fixture.source, &mut Budget::new(usize::MAX), &mut |_| {});
    assert!(matches!(
        result,
        Err(GraphError::InputsChanged { path }) if path == Path::new(FIRST)
    ));
    fixture.assert_overlap();
    let mut reads = fixture.reads.lock().unwrap().clone();
    reads.sort_unstable();
    assert_eq!(reads, [FIRST, SECOND]);
}

struct Fixture {
    source: Unimock,
    completed: Arc<Mutex<Vec<usize>>>,
    reads: Arc<Mutex<Vec<String>>>,
}

impl Fixture {
    fn new(routes: Vec<String>, read: fn(&str) -> Result<Option<Vec<u8>>>) -> Self {
        let caller = thread::current().id();
        let routes = Mutex::new(routes);
        let workers = ThreadWorkers::new(2).unwrap();
        let completed = Arc::new(Mutex::new(Vec::new()));
        let recorded_completions = completed.clone();
        let reads = Arc::new(Mutex::new(Vec::new()));
        let recorded_reads = reads.clone();
        let (release, wait) = mpsc::channel();
        let wait = Mutex::new(wait);
        let source = Unimock::new((
            RenderGenerationMock::resource_routes
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| mem::take(&mut *routes.lock().unwrap())))
                .once(),
            RenderGenerationMock::schedule_capture_window
                .each_call(matching!(_, _))
                .answers_arc(Arc::new(move |_, task, consumer| {
                    workers.capture_window(
                        2,
                        task,
                        &mut ReleaseFirst {
                            inner: consumer,
                            release: &release,
                            completed: &recorded_completions,
                        },
                    );
                }))
                .at_least_times(0),
            RenderGenerationMock::kept_stylesheet
                .each_call(matching!(_))
                .returns(None),
            GeneratedResourcesMock::resource
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, route| {
                    recorded_reads.lock().unwrap().push(route.into());
                    if route == FIRST && thread::current().id() != caller {
                        wait.lock().unwrap().recv().unwrap();
                    }
                    read(route)
                })),
        ));
        Self {
            source,
            completed,
            reads,
        }
    }

    fn assert_overlap(&self) {
        assert_eq!(
            *self.completed.lock().unwrap(),
            [1, 0],
            "the capture workers must finish the second stylesheet while the first waits"
        );
    }
}

struct ReleaseFirst<'a> {
    inner: &'a mut dyn CaptureConsumer,
    release: &'a mpsc::Sender<()>,
    completed: &'a Mutex<Vec<usize>>,
}

impl CaptureConsumer for ReleaseFirst<'_> {
    fn admit(&mut self, index: usize) -> bool {
        self.inner.admit(index)
    }

    fn complete(&mut self, index: usize) -> bool {
        let released = self.inner.complete(index);
        let mut order = self.completed.lock().unwrap();
        if !order.contains(&index) {
            order.push(index);
            if index == 1 {
                self.release.send(()).unwrap();
            }
        }
        released
    }
}
