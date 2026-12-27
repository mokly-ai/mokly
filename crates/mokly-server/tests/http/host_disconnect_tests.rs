//! A render reports its result when the client that requested it disconnects.

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use mokly_graph::error::GraphError;
use mokly_graph::types::{RenderGeneration, RenderGenerationMock};
use mokly_html::diagnostic_code::Code;
use mokly_model::fixed;
use mokly_model::namespace::generated;
use mokly_model::usage::CatalogueUsage;
use mokly_server::application::{Application, HttpApplication};
use mokly_server::clock::MonotonicClock;
use mokly_server::preview::MemoryPreviews;
use mokly_server::work::{Work, Workers};
use tokio::sync::{Notify, oneshot, watch};
use tower::ServiceExt;
use unimock::{MockFn, Unimock, matching};

use super::{
    DOCUMENT, assert_home_consumer, assert_no_consumer_lists, build_state, hosted, rebuild,
    refused_view, run_pass, switching_host_with_refusal, usage,
};
use crate::http::support::Harness;
use crate::http::support::host_output::{Event, HostOutput};

#[tokio::test]
async fn a_disconnected_hosted_request_publishes_and_reports_its_refusal() {
    let entered = Arc::new(Notify::new());
    let (release, wait) = oneshot::channel();
    let wait = Mutex::new(Some(wait));
    let (harness, generation, refuse) = switching_host_with_refusal(false, {
        let entered = entered.clone();
        move || {
            entered.notify_one();
            wait.lock()
                .unwrap()
                .take()
                .unwrap()
                .blocking_recv()
                .unwrap();
        }
    })
    .await;
    let ready = run_pass(&harness).await;
    assert_home_consumer(&ready);

    refuse.store(true, Ordering::SeqCst);
    let request = tokio::spawn(document(harness.app.clone()));
    entered.notified().await;
    request.abort();
    let dropped = request.await;
    release.send(()).unwrap();
    assert!(dropped.unwrap_err().is_cancelled());

    let refused = harness.wait_revision(ready.index.revision + 1).await;
    assert_eq!(usage(&refused), &CatalogueUsage::Unavailable);
    assert_no_consumer_lists(&refused);
    assert_eq!(
        build_state(&harness).await.failed_views,
        [refused_view(&refused.views[DOCUMENT])]
    );
    let rebuilt = rebuild(&harness, &generation);
    assert_eq!(rebuilt.document_keys, refused.document_keys);
    assert_eq!(usage(&rebuilt), &CatalogueUsage::Pending);
    assert!(!rebuilt.completed.contains_key(DOCUMENT));

    let output = harness.host_output.clone();
    harness.close().await;
    assert_eq!(
        failures(&output),
        [
            "[mokly-server/frame_probe] [mokly-static] home/index.mobile.html: [mokly-static/frame_probe] data-mokly-frame-probe-link is reserved for Mokly."
        ]
    );
}

#[tokio::test]
async fn a_disconnected_hosted_request_reports_its_render_error_once() {
    assert_each_render_error_is_reported_once(hosted(|_| {}).await).await;
}

#[tokio::test]
async fn a_disconnected_request_without_a_host_reports_its_render_error_once() {
    assert_each_render_error_is_reported_once(Harness::new().await).await;
}

/// Fail one render whose client disconnected, then one whose client waits for the answer.
async fn assert_each_render_error_is_reported_once(harness: Harness) {
    let entered = Arc::new(Notify::new());
    let (release, wait) = oneshot::channel();
    let generation = failing_document(&harness.generation, entered.clone(), wait);
    let output = Arc::new(HostOutput::default());
    // One worker finishes the report of the first render before the second render starts.
    let work = Arc::new(Workers::new(1, output.clone()));
    let app = Arc::new(Application::new(
        harness.publications.clone(),
        Arc::new(MemoryPreviews::new(
            Arc::new(MonotonicClock::default()),
            "disconnected-request".into(),
        )),
        work.clone(),
        output.clone(),
    ));
    rebuild(&harness, &generation);

    let request = tokio::spawn(document(app.clone()));
    entered.notified().await;
    request.abort();
    let dropped = request.await;
    assert!(dropped.unwrap_err().is_cancelled());
    release.send(()).unwrap();

    assert_eq!(document(app).await, 500);
    work.stop().await;
    assert_eq!(
        failures(&output),
        [
            "[mokly-server/render] [mokly-graph/build-invalid] first render failed",
            "[mokly-server/render] [mokly-graph/build-invalid] later render failed",
        ]
    );
    harness.close().await;
}

/// Every render of the view fails. The first one waits for `release`.
fn failing_document(
    original: &Arc<dyn RenderGeneration>,
    entered: Arc<Notify>,
    release: oneshot::Receiver<()>,
) -> Unimock {
    let release = Mutex::new(Some(release));
    let rendered = original.clone();
    Unimock::new((
        RenderGenerationMock::plans
            .each_call(matching!())
            .returns(original.plans().clone()),
        RenderGenerationMock::catalogue
            .each_call(matching!())
            .returns(original.catalogue().clone()),
        RenderGenerationMock::generation_key
            .each_call(matching!())
            .returns(original.generation_key().to_owned()),
        RenderGenerationMock::render
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, route| {
                if route != DOCUMENT {
                    return rendered.render(route);
                }
                let release = release.lock().unwrap().take();
                let message = if let Some(release) = release {
                    entered.notify_one();
                    release.blocking_recv().unwrap();
                    fixed!("first render failed")
                } else {
                    fixed!("later render failed")
                };
                Err(GraphError::Invalid {
                    route: route.into(),
                    message: message.into(),
                    code: Code::BuildInvalid,
                })
            })),
    ))
}

/// Request the document through the router of `app`, without a connection.
async fn document(app: Arc<Application>) -> u16 {
    app.router(watch::channel(false).1)
        .oneshot(
            Request::builder()
                .uri(format!("/{}", generated(DOCUMENT)))
                .header("host", "127.0.0.1:4173")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap()
        .status()
        .as_u16()
}

fn failures(output: &HostOutput) -> Vec<String> {
    output
        .events()
        .into_iter()
        .filter_map(|event| match event {
            Event::Failure(text) => Some(text),
            Event::Warnings { .. } => None,
        })
        .collect()
}
