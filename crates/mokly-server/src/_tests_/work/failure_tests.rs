//! A job prints its own failure: a panic also without its client, and a preview only while its
//! result still counts.

use std::io;
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;

use mokly_graph::error::GraphError;
use mokly_test_support::capture::Trace;
use tokio::sync::Notify;
use unimock::{MockFn, Unimock, matching};

use crate::backend::{Documents, DocumentsMock};
use crate::diagnostics::{Diagnostics, TracingDiagnostics};
use crate::error::{InternalError, ServerError};
use crate::render_request::Rejection;
use crate::work::{Work, Workers};

use super::support::{BlockGate, cleanup, job, lease, release};

/// The printed failures, each as a short name.
#[derive(Default)]
struct Printed(Mutex<Vec<&'static str>>);

impl Printed {
    fn names(&self) -> Vec<&'static str> {
        self.0.lock().unwrap().clone()
    }
}

impl Diagnostics for Printed {
    fn failed(&self, error: &ServerError) {
        self.0.lock().unwrap().push(match error {
            ServerError::Internal(InternalError::WorkerPanicked) => "panic",
            ServerError::Render { .. } => "render",
            ServerError::Deadline => "deadline",
            _ => "other",
        });
    }
    fn accept_failed(&self, _error: &io::Error) {}
    fn accept_recovered(&self) {}
}

/// Documents whose calls wait for the gate. Each call then ends with `end`.
struct Blocked {
    documents: Arc<dyn Documents>,
    started: Arc<Notify>,
    gate: BlockGate,
}

impl Blocked {
    fn new(end: fn() -> ServerError) -> Self {
        let started = Arc::new(Notify::new());
        let gate: BlockGate = Arc::new((Mutex::new(false), Condvar::new()));
        let wait = {
            let (started, gate) = (started.clone(), gate.clone());
            move || {
                started.notify_one();
                {
                    let released = gate.0.lock().unwrap();
                    let _released = gate.1.wait_while(released, |released| !*released).unwrap();
                }
                end()
            }
        };
        let preview = wait.clone();
        let documents = Unimock::new((
            DocumentsMock::stylesheet
                .each_call(matching!(_))
                .answers_arc(Arc::new(move |_, _| Err(wait()))),
            DocumentsMock::preview
                .each_call(matching!(_, _, _))
                .answers_arc(Arc::new(move |_, _, _, _| Err(preview()))),
        ));
        Self {
            documents: Arc::new(documents.no_verify_in_drop()),
            started,
            gate,
        }
    }
}

fn render_error() -> ServerError {
    ServerError::Render {
        source: GraphError::InputsChanged {
            path: "home".into(),
        },
    }
}

#[tokio::test]
async fn a_panic_prints_one_typed_error_with_and_without_a_waiting_client() {
    for kind in ["file", "preview"] {
        let printed = Arc::new(Printed::default());
        let work = Arc::new(Workers::new(1, printed.clone()));
        let blocked = Blocked::new(|| panic!("a defect"));
        let _cleanup = cleanup(blocked.gate.clone());
        let request = |page: &'static str| {
            let (work, documents) = (work.clone(), blocked.documents.clone());
            async move {
                match kind {
                    "file" => work.stylesheet(documents, "a.css".into()).await.is_err(),
                    _ => matches!(
                        work.preview(job(documents, page, "home", lease())).await,
                        Err(Rejection::RenderFailed)
                    ),
                }
            }
        };
        let lost = tokio::spawn(request("lost"));
        blocked.started.notified().await;
        lost.abort();
        assert!(lost.await.unwrap_err().is_cancelled(), "{kind}");
        release(&blocked.gate);
        assert!(request("waiting").await, "{kind}");
        work.stop().await;
        assert_eq!(printed.names(), ["panic", "panic"], "{kind}");
    }
}

#[test]
fn a_subscriber_of_only_the_request_gets_the_failure_of_its_job() {
    let trace = Trace::default();
    let work = Workers::new(1, Arc::new(TracingDiagnostics));
    let blocked = Blocked::new(render_error);
    release(&blocked.gate);
    let runtime = tokio::runtime::Builder::new_current_thread()
        .build()
        .unwrap();
    let request = work.stylesheet(blocked.documents.clone(), "a.css".into());
    assert!(trace.in_scope(|| runtime.block_on(request)).is_err());
    assert_eq!(trace.events().len(), 1);
}

#[tokio::test]
async fn a_superseded_preview_prints_no_failure() {
    let printed = Arc::new(Printed::default());
    let work = Arc::new(Workers::new(1, printed.clone()));
    let blocked = Blocked::new(render_error);
    let _cleanup = cleanup(blocked.gate.clone());
    let preview = |route: &'static str| {
        let (work, documents) = (work.clone(), blocked.documents.clone());
        tokio::spawn(async move { work.preview(job(documents, "page", route, lease())).await })
    };
    let superseded = preview("old");
    blocked.started.notified().await;
    let latest = preview("new");
    assert!(matches!(
        superseded.await.unwrap(),
        Err(Rejection::StaleRevision)
    ));
    release(&blocked.gate);
    assert!(matches!(
        latest.await.unwrap(),
        Err(Rejection::RenderFailed)
    ));
    work.stop().await;
    assert_eq!(printed.names(), ["render"]);
}

#[tokio::test]
async fn a_preview_over_a_capacity_limit_prints_no_failure() {
    let printed = Arc::new(Printed::default());
    let work = Workers::new(1, printed.clone());
    let blocked = Blocked::new(|| ServerError::PreviewCapacity);
    release(&blocked.gate);
    let preview = job(blocked.documents.clone(), "page", "home", lease());
    assert!(matches!(
        work.preview(preview).await,
        Err(Rejection::Capacity)
    ));
    assert!(printed.names().is_empty());
}

#[tokio::test(start_paused = true)]
async fn a_preview_that_fails_after_its_deadline_prints_only_the_deadline() {
    let printed = Arc::new(Printed::default());
    let work = Arc::new(Workers::new(1, printed.clone()));
    let blocked = Blocked::new(render_error);
    let _cleanup = cleanup(blocked.gate.clone());
    let documents = blocked.documents.clone();
    let task = tokio::spawn({
        let work = work.clone();
        async move { work.preview(job(documents, "page", "home", lease())).await }
    });
    blocked.started.notified().await;
    tokio::time::advance(Duration::from_secs(10)).await;
    assert!(matches!(task.await.unwrap(), Err(Rejection::RenderFailed)));
    release(&blocked.gate);
    work.stop().await;
    assert_eq!(printed.names(), ["deadline"]);
}
