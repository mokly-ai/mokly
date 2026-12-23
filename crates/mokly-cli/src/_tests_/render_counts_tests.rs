//! One-shot capture counts follow the planned documents and the capture window.

use std::sync::{Arc, Barrier, Mutex, mpsc};
use std::thread;

use mokly_compare::comparison_types::{Comparison, ComparisonMock};
use mokly_compare::error::Error;
use mokly_graph::capture_window::CaptureConsumerMock;
use mokly_graph::error::{GraphError, Result};
use mokly_graph::types::{RenderGeneration, RenderGenerationMock, RenderSummary};
use mokly_graph::workers::{ComparisonTaskMock, DocumentWorker, ValidatedView};
use mokly_html::error::HtmlError;
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use unimock::{MockFn, Unimock, matching};

use crate::cancellation::Cancellation;

use super::render_count_support::{Command, capture, plans, source};

#[test]
fn head_capture_reaches_its_plan_total() {
    let command = Command::new();
    let workers = command.workers.clone();
    let head = source(&["head/a", "head/b", "head/c"], move || {
        capture(workers.as_ref(), 3);
    });
    command.engine().capture_head(head).unwrap();
    assert_eq!(
        *command.reported.lock().unwrap(),
        [(0, 3), (1, 3), (2, 3), (3, 3)]
    );
}

#[test]
fn base_capture_reaches_its_own_plan_total() {
    let command = Command::new();
    let comparison = command.engine();
    let workers = command.workers.clone();
    let head = source(&["head/a"], move || capture(workers.as_ref(), 1));
    comparison.capture_head(head).unwrap();
    let workers = command.workers.clone();
    let base = source(&["base/a", "base/b"], move || capture(workers.as_ref(), 2));
    comparison.capture_base(base).unwrap();
    assert_eq!(
        *command.reported.lock().unwrap(),
        [(0, 1), (1, 1), (0, 2), (1, 2), (2, 2)]
    );
}

#[test]
fn failed_render_does_not_advance_the_count_while_another_render_is_blocked() {
    let command = Command::new();
    let reported = command.reported.clone();
    let during = Arc::new(Mutex::new(Vec::new()));
    let observed = during.clone();
    let entered = Barrier::new(2);
    let (release, released) = mpsc::channel();
    let released = Mutex::new(released);
    let head = command.generation(&["a-blocked", "b-failed", "c-next"], move |path| {
        match path {
            "a-blocked" => {
                entered.wait();
                released.lock().unwrap().recv().unwrap();
            }
            "b-failed" => {
                entered.wait();
                return Err(HtmlError::FragmentUnavailable {
                    handle: "b-failed".into(),
                });
            }
            "c-next" => {
                *observed.lock().unwrap() = reported.lock().unwrap().clone();
                release.send(()).unwrap();
            }
            _ => unreachable!(),
        }
        Ok(())
    });
    let Err(Error::Graph {
        source: GraphError::Attempt { failures, .. },
    }) = command.engine().capture_head(head)
    else {
        panic!("expected a graph capture failure");
    };
    assert!(matches!(&failures[..], [GraphError::Document { entry, .. }] if entry == "b-failed"));
    assert_eq!(*during.lock().unwrap(), [(0, 3)]);
    assert_eq!(*command.reported.lock().unwrap(), [(0, 3), (1, 3), (2, 3)]);
}

#[test]
fn interrupt_keeps_the_last_successful_count_when_queued_documents_are_cancelled() {
    let command = Command::with_capacity(1);
    let cancellation = command.cancellation.clone();
    let started = Arc::new(Mutex::new(Vec::new()));
    let rendered = started.clone();
    let head = command.generation(
        &["a-rendered", "b-interrupted", "c-queued", "d-queued"],
        move |path| {
            rendered.lock().unwrap().push(path.to_owned());
            if path == "b-interrupted" {
                cancellation.interrupt();
                return Err(HtmlError::Runtime {
                    source: RuntimeDiagnostic {
                        code: RuntimeCode::Cancelled,
                        message: MessageText::from(fixed!("build cancelled")),
                    },
                });
            }
            Ok(())
        },
    );
    let Err(Error::Graph {
        source: GraphError::Attempt { failures, .. },
    }) = command.engine().capture_head(head)
    else {
        panic!("expected a graph capture failure");
    };
    assert_eq!(failures.len(), 3);
    for failure in &failures[1..] {
        let GraphError::Runtime { source } = failure else {
            panic!("expected queued render cancellation: {failure}");
        };
        assert_eq!(source.code, RuntimeCode::Cancelled);
        assert_eq!(source.message, "build cancelled");
    }
    assert!(command.cancellation.requested());
    assert_eq!(*started.lock().unwrap(), ["a-rendered", "b-interrupted"]);
    assert_eq!(*command.reported.lock().unwrap(), [(0, 4), (1, 4)]);
}

#[test]
fn parallel_documents_count_once_when_a_slot_release_is_retried() {
    let command = Command::new();
    let workers = command.workers.clone();
    let reported = command.reported.clone();
    let head = source(&["head/slow", "head/fast"], move || {
        let entered = Arc::new(Barrier::new(2));
        let (release, released) = mpsc::channel();
        let released = Mutex::new(released);
        let observer = workers.capture_observer().unwrap();
        let task = Unimock::new(ComparisonTaskMock::run.each_call(matching!(_)).answers_arc(
            Arc::new(move |_, index| {
                entered.wait();
                if index == 0 {
                    released.lock().unwrap().recv().unwrap();
                }
                observer.rendered();
            }),
        ));
        let reported = reported.clone();
        let mut consumer = Unimock::new((
            CaptureConsumerMock::admit
                .each_call(matching!(_))
                .answers(&|_, index| index < 2),
            CaptureConsumerMock::complete
                .next_call(matching!(1))
                .answers_arc(Arc::new(move |_, _| {
                    let counts = reported.lock().unwrap().clone();
                    release.send(()).unwrap();
                    assert_eq!(counts, [(0, 2), (1, 2)]);
                    false
                })),
            CaptureConsumerMock::complete
                .next_call(matching!(0))
                .returns(true),
            CaptureConsumerMock::complete
                .next_call(matching!(1))
                .returns(true),
        ));
        workers.capture_window(2, &task, &mut consumer);
    });
    command.engine().capture_head(head).unwrap();
    assert_eq!(*command.reported.lock().unwrap(), [(0, 2), (1, 2), (2, 2)]);
}

#[test]
fn early_base_renders_stay_uncounted_while_base_capture_is_active() {
    let command = Command::new();
    let workers = command.workers.clone();
    let base = source(&["base/a", "base/b"], move || {
        thread::scope(|scope| {
            let (start, started) = mpsc::channel();
            let (release, released) = mpsc::channel();
            let workers = workers.as_ref();
            scope.spawn(move || {
                let released = Mutex::new(released);
                let prefetch =
                    Unimock::new(ComparisonTaskMock::run.some_call(matching!(0)).answers_arc(
                        Arc::new(move |_, _| {
                            start.send(()).unwrap();
                            let _ = released.lock().unwrap().recv();
                        }),
                    ));
                workers.prefetch_tasks(1, &prefetch);
            });
            started.recv().unwrap();
            capture(workers, 2);
            release.send(()).unwrap();
        });
    });
    command.engine().capture_base(base).unwrap();
    assert_eq!(*command.reported.lock().unwrap(), [(0, 2), (1, 2), (2, 2)]);
}

struct ValidDocument;

impl DocumentWorker for ValidDocument {
    fn validate(&self, route: &str) -> Result<ValidatedView> {
        Ok(ValidatedView {
            route: route.into(),
            anchors: Default::default(),
            links: Vec::new(),
            closure: Default::default(),
            warnings: Vec::new(),
        })
    }
}

#[test]
fn fallback_head_validation_leaves_the_completed_count_in_order() {
    let command = Command::new();
    let workers = command.workers.clone();
    let comparison = command.comparison(Arc::new(Unimock::new(
        ComparisonMock::capture_head
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, generation| {
                capture(workers.as_ref(), 2);
                Ok(generation)
            })),
    )));
    let workers = command.workers.clone();
    let source: Arc<dyn RenderGeneration> = Arc::new(Unimock::new((
        plans(&["head/a", "head/b"]),
        RenderGenerationMock::render_all
            .some_call(matching!())
            .answers_arc(Arc::new(move |_| {
                let routes = ["head/a".into(), "head/b".into()];
                let rendered = workers.run(&routes, &ValidDocument);
                Ok(RenderSummary {
                    documents: rendered.into_iter().collect::<Result<Vec<_>>>()?.len(),
                    ..Default::default()
                })
            })),
    )));
    let head = comparison.capture_head(source).unwrap();
    assert_eq!(head.render_all().unwrap().documents, 2);
    assert_eq!(*command.reported.lock().unwrap(), [(0, 2), (1, 2), (2, 2)]);
}

#[test]
fn captures_outside_a_pass_report_no_count_even_after_capture_fails_to_start() {
    let command = Command::new();
    capture(command.workers.as_ref(), 1);
    let comparison = command.comparison(Arc::new(Unimock::new(
        ComparisonMock::capture_head
            .some_call(matching!(_))
            .returns(Err(Error::Cancelled)),
    )));
    let head = Arc::new(Unimock::new(plans(&["head/a"])));
    assert!(matches!(
        comparison.capture_head(head),
        Err(Error::Cancelled)
    ));
    capture(command.workers.as_ref(), 1);
    assert!(command.reported.lock().unwrap().is_empty());
}
