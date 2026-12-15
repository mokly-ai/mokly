//! A hosted render verdict outlives the HTTP handler that admitted its render.

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::http::Request;
use mokly_model::namespace::generated;
use mokly_model::usage::CatalogueUsage;
use mokly_server::application::HttpApplication;
use tokio::sync::{Notify, oneshot, watch};
use tower::ServiceExt;

use super::{
    DOCUMENT, assert_home_consumer, assert_no_consumer_lists, build_state, rebuild, refused_view,
    run_pass, switching_host_with_refusal, usage,
};
use crate::http::support::host_output::Event;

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
    let request = tokio::spawn(
        harness.app.clone().router(watch::channel(false).1).oneshot(
            Request::builder()
                .uri(format!("/{}", generated(DOCUMENT)))
                .header("host", "127.0.0.1:4173")
                .body(Body::empty())
                .unwrap(),
        ),
    );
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
    let failures: Vec<_> = output
        .events()
        .into_iter()
        .filter_map(|event| match event {
            Event::Failure(text) => Some(text),
            Event::Warnings { .. } => None,
        })
        .collect();
    assert_eq!(
        failures,
        [
            "[mokly-server/frame_probe] [mokly-static] home/index.mobile.html: [mokly-static/frame_probe] data-mokly-frame-probe-link is reserved for Mokly."
        ]
    );
}
