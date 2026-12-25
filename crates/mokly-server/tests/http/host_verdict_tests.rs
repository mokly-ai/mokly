//! Hosted verdict changes republish the same document key and its consumer lists.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_graph::types::RenderGenerationMock;
use mokly_html::composition::Composed;
use mokly_html::tree;
use mokly_model::build_state::PendingView;
use mokly_model::namespace::generated;
use mokly_model::usage::CatalogueUsage;
use mokly_server::publication::{PublicationWriter, Publications};
use mokly_server::snapshot::Snapshot;
use serde_json::Value;
use unimock::{MockFn, Unimock, matching};

use super::run_pass;
use crate::http::support::Harness;
use crate::http::support::host_fixture::{DOCUMENT, build_state, get, hosted, refused_view};

#[path = "host_disconnect_tests.rs"]
mod host_disconnect_tests;
#[path = "host_rebuild_tests.rs"]
mod host_rebuild_tests;
#[path = "host_recovery_tests.rs"]
mod host_recovery_tests;

async fn switching_host(refused: bool) -> (Harness, Unimock, Arc<AtomicBool>) {
    switching_host_with_refusal(refused, || {}).await
}

async fn switching_host_with_refusal(
    refused: bool,
    before_refusal: impl Fn() + Send + Sync + 'static,
) -> (Harness, Unimock, Arc<AtomicBool>) {
    switching_host_with_edit(refused, move |document| {
        before_refusal();
        refuse_probe(document);
    })
    .await
}

fn refuse_probe(document: &mut Composed) {
    document.tree.push(tree::element(
        "main",
        &[("data-mokly-frame-probe-link", "0")],
        vec![],
    ));
}

/// The switch applies `edit` to each later render of the view.
async fn switching_host_with_edit(
    refused: bool,
    edit: impl Fn(&mut Composed) + Send + Sync + 'static,
) -> (Harness, Unimock, Arc<AtomicBool>) {
    let harness = hosted(|_| {}).await;
    let original = harness.generation.clone();
    let refuse = Arc::new(AtomicBool::new(refused));
    let generation = Unimock::new((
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
            .answers_arc(Arc::new({
                let refuse = refuse.clone();
                move |_, route| {
                    let mut artifact = original.render(route)?;
                    if route == DOCUMENT && refuse.load(Ordering::SeqCst) {
                        edit(Arc::make_mut(&mut artifact).document.as_mut().unwrap());
                    }
                    Ok(artifact)
                }
            })),
    ));
    rebuild(&harness, &generation);
    (harness, generation, refuse)
}

fn rebuild(harness: &Harness, generation: &Unimock) -> Arc<Snapshot> {
    let next = harness.project_replacement(Arc::new(generation.clone()));
    assert!(harness.publications.replace(next.clone()));
    next
}

fn usage(snapshot: &Snapshot) -> &CatalogueUsage {
    let route = &snapshot.views[DOCUMENT];
    &snapshot.details[&route.path]
        .views
        .iter()
        .find(|view| {
            Some(view.viewport) == route.viewport && view.color_scheme == route.color_scheme
        })
        .unwrap()
        .usage
}

fn assert_home_consumer(snapshot: &Snapshot) {
    let used_by = snapshot.details["components/button"]
        .workspace
        .as_ref()
        .unwrap()
        .used_by
        .as_ref()
        .unwrap();
    let route = &snapshot.views[DOCUMENT];
    assert!(used_by.iter().any(|link| {
        link.entry_path == "home"
            && Some(link.viewport) == route.viewport
            && link.color_scheme == route.color_scheme
    }));
}

fn assert_no_consumer_lists(snapshot: &Snapshot) {
    for (path, detail) in &snapshot.details {
        assert!(detail.workspace.is_none(), "{path} still has a workspace");
    }
}

async fn assert_refusal(harness: &Harness, path: &str, previous: &Snapshot) -> Arc<Snapshot> {
    let response = get(harness, path).await;
    assert_eq!(response.status(), 500);
    let body: Value = response.json().await.unwrap();
    assert_eq!(body["code"], "render-failed");
    assert_eq!(
        harness.publications.current().documents.usage(DOCUMENT),
        Some(CatalogueUsage::Unavailable)
    );
    let next = harness.wait_revision(previous.index.revision + 1).await;
    assert_eq!(next.index.revision, previous.index.revision + 1);
    assert_eq!(usage(&next), &CatalogueUsage::Unavailable);
    assert_no_consumer_lists(&next);
    assert_eq!(
        build_state(harness).await.failed_views,
        [refused_view(&next.views[DOCUMENT])]
    );
    assert!(Arc::ptr_eq(&next.documents, &previous.documents));
    next
}

#[tokio::test]
async fn a_later_hosted_refusal_replaces_ready_usage_and_prevents_rebuild_reuse() {
    let (harness, generation, refuse) = switching_host(false).await;
    let ready = run_pass(&harness).await;
    assert!(matches!(usage(&ready), CatalogueUsage::Ready { .. }));
    assert_home_consumer(&ready);

    refuse.store(true, Ordering::SeqCst);
    let refused = assert_refusal(&harness, &generated(DOCUMENT), &ready).await;
    let rebuilt = rebuild(&harness, &generation);
    assert_eq!(rebuilt.document_keys, refused.document_keys);
    assert_eq!(usage(&rebuilt), &CatalogueUsage::Pending);
    assert!(!rebuilt.completed.contains_key(DOCUMENT));
    let route = &rebuilt.views[DOCUMENT];
    let pending: Vec<_> = build_state(&harness)
        .await
        .pending_views
        .into_iter()
        .filter(|view| view.viewport.is_some())
        .collect();
    assert_eq!(
        pending,
        [PendingView {
            path: route.path.clone(),
            viewport: route.viewport,
            color_scheme: route.color_scheme,
        }]
    );
    harness.close().await;
}

#[tokio::test]
async fn a_hosted_refusal_replaces_usage_reused_by_a_rebuild() {
    let (harness, generation, refuse) = switching_host(false).await;
    let old = run_pass(&harness).await;
    let reused = rebuild(&harness, &generation);
    assert_eq!(reused.document_keys, old.document_keys);
    assert!(reused.completed.contains_key(DOCUMENT));
    assert_eq!(
        reused.documents.usage(DOCUMENT),
        old.documents.usage(DOCUMENT)
    );
    assert_eq!(usage(&reused), usage(&old));
    assert_home_consumer(&reused);

    refuse.store(true, Ordering::SeqCst);
    assert_refusal(&harness, &generated(DOCUMENT), &reused).await;
    harness.close().await;
}
