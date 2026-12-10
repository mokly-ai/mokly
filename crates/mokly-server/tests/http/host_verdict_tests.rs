//! Hosted verdict changes republish the same document key and its consumer lists.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};

use mokly_graph::types::RenderGenerationMock;
use mokly_html::tree;
use mokly_model::build_state::PendingView;
use mokly_model::namespace::generated;
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::routes::element_map;
use mokly_model::usage::CatalogueUsage;
use mokly_server::changes::ChangeToken;
use mokly_server::publication::{PublicationWriter, Publications};
use mokly_server::snapshot::Snapshot;
use serde_json::Value;
use tokio::sync::broadcast::error::TryRecvError;
use unimock::{MockFn, Unimock, matching};

use super::run_pass;
use crate::http::support::Harness;
use crate::http::support::host_fixture::{
    DOCUMENT, accepted_comparison, build_state, get, hosted, refused_view,
};

async fn switching_host(refused: bool) -> (Harness, Unimock, Arc<AtomicBool>) {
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
                        let document = Arc::make_mut(&mut artifact).document.as_mut().unwrap();
                        document.tree.push(tree::element(
                            "main",
                            &[("data-mokly-frame-probe-link", "0")],
                            vec![],
                        ));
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
async fn a_later_hosted_pass_restores_usage_and_consumer_lists_with_ready_changes() {
    let (harness, _generation, refuse) = switching_host(true).await;
    let refused = run_pass(&harness).await;
    assert_eq!(usage(&refused), &CatalogueUsage::Unavailable);
    assert_eq!(
        build_state(&harness).await.failed_views,
        [refused_view(&refused.views[DOCUMENT])]
    );
    assert!(
        harness
            .publications
            .changes(
                &refused,
                ChangesStatus::Ready,
                Some(accepted_comparison(&harness.generation)),
                &ChangeToken::default(),
                None,
            )
            .unwrap()
    );
    let before = harness.publications.current();
    assert_no_consumer_lists(&before);

    refuse.store(false, Ordering::SeqCst);
    assert_eq!(get(&harness, &generated(DOCUMENT)).await.status(), 200);
    let settled = before.documents.usage(DOCUMENT);
    assert!(matches!(settled, Some(CatalogueUsage::Ready { .. })));
    let recovered = harness.wait_revision(before.index.revision + 1).await;
    assert_eq!(recovered.index.revision, before.index.revision + 1);
    assert_eq!(usage(&recovered), &settled.unwrap());
    assert_eq!(recovered.index.changes_status, ChangesStatus::Ready);
    assert_home_consumer(&recovered);
    let state = build_state(&harness).await;
    assert!(state.pending_views.is_empty());
    assert!(state.failed_views.is_empty());
    let mut updates = harness.publications.subscribe().updates;
    harness
        .publications
        .completed(&recovered, DOCUMENT)
        .unwrap();
    assert_eq!(
        harness.publications.current().index.revision,
        recovered.index.revision
    );
    assert!(matches!(updates.try_recv(), Err(TryRecvError::Empty)));
    harness.close().await;
}

#[tokio::test]
async fn a_hosted_map_refusal_replaces_usage_reused_by_a_rebuild() {
    let (harness, generation, refuse) = switching_host(false).await;
    let old = run_pass(&harness).await;
    let reused = rebuild(&harness, &generation);
    assert_eq!(reused.document_keys, old.document_keys);
    assert!(reused.completed.contains_key(DOCUMENT));
    assert_eq!(reused.documents.usage(DOCUMENT), None);
    assert_eq!(usage(&reused), usage(&old));
    assert_home_consumer(&reused);

    refuse.store(true, Ordering::SeqCst);
    assert_refusal(
        &harness,
        &element_map(&reused.document_keys[DOCUMENT]),
        &reused,
    )
    .await;
    harness.close().await;
}
