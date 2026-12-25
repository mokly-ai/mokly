//! Rebuild reuse checks the verdict before projection and before installation.

use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use mokly_model::namespace::{generated, viewer};
use mokly_model::usage::CatalogueUsage;
use mokly_server::error::ServerError;
use mokly_server::publication::Publications;
use mokly_server::snapshot::{RebuildInstall, Snapshot};
use reqwest::StatusCode;
use serde_json::{Value, json};
use tokio::sync::{Notify, oneshot};

use super::{
    DOCUMENT, Harness, assert_home_consumer, assert_no_consumer_lists, assert_refusal, build_state,
    get, refuse_probe, refused_view, run_pass, switching_host, switching_host_with_edit,
    switching_host_with_refusal, usage,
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
async fn a_hosted_refusal_after_two_installs_reaches_the_newest_catalogue() {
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
        let mut previous = ready.clone();
        for _ in 0..2 {
            let next = harness.project_replacement(Arc::new(generation.clone()));
            assert!(next.completed.contains_key(DOCUMENT));
            assert!(matches!(
                next.install_rebuild(&previous, harness.publications.as_ref()),
                RebuildInstall::Installed
            ));
            previous = next;
        }
        release.send(()).unwrap();
        previous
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

#[tokio::test]
async fn a_rebuild_delivers_the_usage_of_a_recovery_before_its_install() {
    let edits = AtomicUsize::new(0);
    let (harness, generation, edit) = switching_host_with_edit(false, move |document| {
        if edits.fetch_add(1, Ordering::SeqCst) == 0 {
            refuse_probe(document);
        } else {
            document.usage = empty_usage();
        }
    })
    .await;
    let ready = run_pass(&harness).await;
    assert_home_consumer(&ready);
    let stale = harness.project_replacement(Arc::new(generation.clone()));

    // The current-thread runtime cannot poll the completion queue during these reads.
    edit.store(true, Ordering::SeqCst);
    assert!(ready.documents.generated(DOCUMENT).is_err());
    assert!(ready.documents.generated(DOCUMENT).unwrap().is_some());
    assert!(matches!(
        stale.install_rebuild(&ready, harness.publications.as_ref()),
        RebuildInstall::RefusedReuse
    ));
    let next = harness.project_replacement(Arc::new(generation.clone()));
    assert!(matches!(
        next.install_rebuild(&ready, harness.publications.as_ref()),
        RebuildInstall::Installed
    ));

    assert!(next.completed.contains_key(DOCUMENT));
    assert_eq!(usage(&next), &empty_usage());
    let home: Value = get(&harness, &viewer("entries/home.json"))
        .await
        .json()
        .await
        .unwrap();
    let route = &next.views[DOCUMENT];
    let entries = home["entries"].as_array().unwrap();
    let views = entries
        .iter()
        .find(|entry| entry["path"] == route.path.as_str())
        .unwrap()["views"]
        .as_array()
        .unwrap();
    let view = views
        .iter()
        .find(|view| {
            view["viewport"] == json!(route.viewport)
                && view["colorScheme"] == json!(route.color_scheme)
        })
        .unwrap();
    assert_eq!(view["usage"], json!(empty_usage()));
    harness.close().await;
}

fn empty_usage() -> CatalogueUsage {
    CatalogueUsage::Ready {
        instances: vec![],
        slots: vec![],
        ranges: vec![],
    }
}
