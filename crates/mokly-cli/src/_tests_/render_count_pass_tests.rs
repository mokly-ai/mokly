//! A head-only pass counts its documents against its own plan total.

use std::sync::{Arc, Barrier, Mutex, mpsc};

use mokly_compare::build_head_pass::HeadPassInput;
use mokly_compare::comparison_types::{Comparison, ComparisonMock, ViewKey, ViewSink};
use mokly_compare::error::{Error, Result};
use mokly_graph::cache::Artifact;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderSummary};
use mokly_html::error::HtmlError;
use mokly_model::runtime_diagnostic::{RuntimeCode, RuntimeDiagnostic};
use unimock::{MockFn, Unimock, matching};

use crate::cancellation::Cancellation;

use super::render_count_support::{Command, plans};

struct NoWrites;

impl ViewSink for NoWrites {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        _: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        Ok(())
    }
}

/// Run the head-only pass of the generation with no writes and no caller progress.
fn head_pass(comparison: &dyn Comparison, head: &dyn RenderGeneration) -> Result<RenderSummary> {
    comparison.head_pass(HeadPassInput {
        head,
        sink: &NoWrites,
        progress: None,
    })
}

#[test]
fn head_pass_publishes_its_plan_total_and_counts_each_reported_read() {
    let command = Command::pass(2);
    let comparison = command.comparison(Arc::new(Unimock::new(
        ComparisonMock::head_pass
            .some_call(matching!(_))
            .answers_arc(Arc::new(|_, input: HeadPassInput<'_>| {
                if let Some(progress) = input.progress {
                    for _ in 0..3 {
                        progress.rendered();
                    }
                }
                Ok(RenderSummary {
                    documents: 3,
                    ..Default::default()
                })
            })),
    )));
    let head = Unimock::new(plans(&[
        "a/index.html",
        "b/index.html",
        "c/index.html",
        "d/index.html",
        "e/index.html",
    ]));

    let summary = comparison.head_pass(HeadPassInput {
        head: &head,
        sink: &NoWrites,
        progress: None,
    });
    assert_eq!(summary.map(|summary| summary.documents).ok(), Some(3));
    assert_eq!(
        *command.reported.lock().unwrap(),
        [(0, 5), (1, 5), (2, 5), (3, 5)]
    );
}

#[test]
fn head_pass_reaches_its_plan_total() {
    let command = Command::pass(2);
    let head = command.generation(&["head/a", "head/b", "head/c"], |_| Ok(()));
    head_pass(&command.engine(), head.as_ref()).unwrap();
    assert_eq!(
        *command.reported.lock().unwrap(),
        [(0, 3), (1, 3), (2, 3), (3, 3)]
    );
}

#[test]
fn failed_read_does_not_advance_the_count_while_another_read_is_blocked() {
    let command = Command::pass(2);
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
    }) = head_pass(&command.engine(), head.as_ref())
    else {
        panic!("expected a graph failure of the head pass");
    };
    assert!(matches!(&failures[..], [GraphError::Document { entry, .. }] if entry == "b-failed"));
    assert_eq!(*during.lock().unwrap(), [(0, 3)]);
    assert_eq!(*command.reported.lock().unwrap(), [(0, 3), (1, 3), (2, 3)]);
}

#[test]
fn interrupt_keeps_the_last_successful_count_when_queued_reads_are_cancelled() {
    let command = Command::pass(1);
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
                        message: "build cancelled".into(),
                    },
                });
            }
            Ok(())
        },
    );
    let Err(Error::Graph {
        source: GraphError::Attempt { failures, .. },
    }) = head_pass(&command.engine(), head.as_ref())
    else {
        panic!("expected a graph failure of the head pass");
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

/// Releases the slow read when a view is written, and keeps the counts of each write.
struct ReleasingWrites {
    reported: Arc<Mutex<Vec<(usize, usize)>>>,
    release: mpsc::Sender<()>,
    seen: Mutex<Vec<Vec<(usize, usize)>>>,
}

impl ViewSink for ReleasingWrites {
    fn view(
        &self,
        _: ViewKey,
        _: Option<(&str, &Artifact)>,
        _: Option<(&str, &Artifact)>,
    ) -> Result<()> {
        let counts = self.reported.lock().unwrap().clone();
        self.seen.lock().unwrap().push(counts);
        self.release.send(()).unwrap();
        Ok(())
    }
}

#[test]
fn parallel_reads_count_each_document_once() {
    let command = Command::pass(2);
    let entered = Barrier::new(2);
    let (release, released) = mpsc::channel();
    let released = Mutex::new(released);
    let head = command.generation(&["head/fast", "head/slow"], move |path| {
        entered.wait();
        if path == "head/slow" {
            released.lock().unwrap().recv().unwrap();
        }
        Ok(())
    });
    let sink = ReleasingWrites {
        reported: command.reported.clone(),
        release,
        seen: Mutex::default(),
    };
    command
        .engine()
        .head_pass(HeadPassInput {
            head: head.as_ref(),
            sink: &sink,
            progress: None,
        })
        .unwrap();
    assert_eq!(
        *sink.seen.lock().unwrap(),
        [vec![(0, 2), (1, 2)], vec![(0, 2), (1, 2), (2, 2)]]
    );
    assert_eq!(*command.reported.lock().unwrap(), [(0, 2), (1, 2), (2, 2)]);
}
