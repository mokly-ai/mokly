//! Rebuild reuse checks the verdict before projection and before installation.

use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex};

use mokly_model::namespace::generated;
use mokly_model::usage::CatalogueUsage;
use mokly_server::error::ServerError;
use mokly_server::publication::Publications;
use mokly_server::snapshot::{RebuildInstall, Snapshot};
use reqwest::StatusCode;
use tokio::sync::{Notify, oneshot};

use super::{
    DOCUMENT, Harness, assert_no_consumer_lists, assert_refusal, build_state, get, refused_view,
    run_pass, switching_host, switching_host_with_refusal, usage,
};

async fn install_pending_and_render(
    harness: &Harness,
    candidate: Arc<Snapshot>,
    previous: &Snapshot,
) {
    assert_eq!(candidate.document_keys, previous.document_keys);
    assert_eq!(usage(&candidate), &CatalogueUsage::Pending);
    assert!(!candidate.completed.contains_key(DOCUMENT));
    assert!(matches!(
        candidate.install_rebuild(previous, harness.publications.as_ref()),
        RebuildInstall::Installed
    ));

    let completed = run_pass(harness).await;
    assert_eq!(usage(&completed), &CatalogueUsage::Unavailable);
    assert_eq!(
        build_state(harness).await.failed_views,
        [refused_view(&completed.views[DOCUMENT])]
    );
}

#[tokio::test]
async fn an_unpublished_hosted_refusal_invalidates_reuse_and_the_next_pass_renders() {
    let (harness, generation, refuse) = switching_host(false).await;
    let ready = run_pass(&harness).await;
    let stale = harness.project_replacement(Arc::new(generation.clone()));
    assert!(stale.completed.contains_key(DOCUMENT));

    // The current-thread runtime cannot poll the completion queue during these reads.
    refuse.store(true, Ordering::SeqCst);
    assert!(matches!(
        ready.documents.generated(DOCUMENT),
        Err(ServerError::FrameProbe { .. })
    ));
    assert_eq!(
        harness.publications.current().index.revision,
        ready.index.revision
    );
    assert!(matches!(usage(&ready), CatalogueUsage::Ready { .. }));
    let candidate = harness.project_replacement(Arc::new(generation.clone()));
    assert_eq!(usage(&candidate), &CatalogueUsage::Pending);
    assert!(matches!(
        stale.install_rebuild(&ready, harness.publications.as_ref()),
        RebuildInstall::RefusedReuse
    ));

    install_pending_and_render(&harness, candidate, &ready).await;
    harness.close().await;
}

#[tokio::test]
async fn a_hosted_refusal_published_during_rebuild_requires_a_new_projection() {
    let (harness, generation, refuse) = switching_host(false).await;
    let ready = run_pass(&harness).await;
    let stale = harness.project_replacement(Arc::new(generation.clone()));
    assert!(stale.completed.contains_key(DOCUMENT));

    refuse.store(true, Ordering::SeqCst);
    let refused = assert_refusal(&harness, &generated(DOCUMENT), &ready).await;
    assert!(matches!(
        stale.install_rebuild(&ready, harness.publications.as_ref()),
        RebuildInstall::RefusedReuse
    ));
    let candidate = harness.project_replacement(Arc::new(generation.clone()));
    install_pending_and_render(&harness, candidate, &refused).await;
    harness.close().await;
}

#[tokio::test]
async fn a_hosted_refusal_after_the_install_reaches_the_new_catalogue() {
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
    refuse.store(true, Ordering::SeqCst);
    let path = generated(DOCUMENT);
    let (response, installed) = tokio::join!(get(&harness, &path), async {
        entered.notified().await;
        let candidate = harness.project_replacement(Arc::new(generation.clone()));
        assert!(candidate.completed.contains_key(DOCUMENT));
        assert!(matches!(
            candidate.install_rebuild(&ready, harness.publications.as_ref()),
            RebuildInstall::Installed
        ));
        release.send(()).unwrap();
        candidate
    });
    assert_eq!(response.status(), StatusCode::INTERNAL_SERVER_ERROR);

    let failed = [refused_view(&installed.views[DOCUMENT])];
    assert_eq!(build_state(&harness).await.failed_views, failed);
    let published = harness.wait_revision(installed.index.revision + 1).await;
    assert!(Arc::ptr_eq(&published.documents, &installed.documents));
    assert_eq!(usage(&published), &CatalogueUsage::Unavailable);
    assert_no_consumer_lists(&published);
    assert_eq!(build_state(&harness).await.failed_views, failed);
    harness.close().await;
}
