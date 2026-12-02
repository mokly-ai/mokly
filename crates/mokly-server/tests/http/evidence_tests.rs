//! Serve publishes fenced detail evidence with the completed views of its generation.

use mokly_model::readers;
use mokly_model::usage::CatalogueUsage;
use mokly_server::publication::{PublicationWriter, Publications};
use mokly_server::snapshot::{Projector, SnapshotFactory, SnapshotInput};

use super::support;

#[tokio::test]
async fn served_index_lists_the_id_of_a_completed_detail() {
    let harness = support::Harness::new().await;
    let response = harness
        .client
        .get(format!(
            "{}/static/mokly-generated/home/index.mobile.html",
            harness.url
        ))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    harness.wait_revision(2).await;
    let detail = readers::detail(
        &harness
            .client
            .get(format!("{}/mokly-viewer/entries/home.json", harness.url))
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap(),
    )
    .unwrap()
    .remove(0);
    assert_eq!(detail.revision, Some(2));
    let index = readers::index(
        &harness
            .client
            .get(format!("{}/mokly-viewer/index.json", harness.url))
            .send()
            .await
            .unwrap()
            .text()
            .await
            .unwrap(),
    )
    .unwrap();
    assert_eq!(detail.revision, Some(index.revision));
    assert_eq!(
        index
            .screens
            .iter()
            .find(|entry| entry.fields().entry.path == "home")
            .unwrap()
            .detail_id(),
        Some(detail.detail_id.as_str())
    );
    harness.close().await;
}

#[tokio::test]
async fn failed_renders_publish_unavailable_usage_without_inventing_consumer_lists() {
    let harness = support::Harness::with_edit(|root| {
        std::fs::write(root.join("specs/home.screen.html"), "---\ntitle: Home\nprops: {target: missing}\n---\n<h1 id=\"home\">Home</h1><a href=\"mock:{{target}}\">Go</a>").unwrap();
    }).await;
    let response = harness
        .client
        .get(format!(
            "{}/static/mokly-generated/home/index.mobile.html",
            harness.url
        ))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 500);
    let current = harness.wait_revision(2).await;
    assert_eq!(current.index.revision, 2);
    assert!(matches!(
        current.details["home"].views[0].usage,
        CatalogueUsage::Unavailable
    ));
    assert!(current.details["components/button"].workspace.is_none());
    let response = harness
        .client
        .get(format!(
            "{}/static/mokly-generated/components/button/index.mobile.html",
            harness.url
        ))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let current = harness.wait_revision(3).await;
    assert_eq!(current.index.revision, 3);
    assert!(matches!(
        current.details["components/button"].views[0].usage,
        CatalogueUsage::Ready { .. }
    ));
    assert!(current.details["components/button"].workspace.is_none());
    harness.close().await;
}

#[tokio::test]
async fn a_completion_from_a_replaced_backend_cannot_publish_even_when_keys_match() {
    let harness = support::Harness::new().await;
    let replacement = support::Harness::new().await;
    let projector = Projector {
        deployment_id: harness.snapshot.index.deployment_id.clone(),
        render_token: harness.snapshot.render_token.clone(),
    };
    let next = projector
        .create(
            replacement.generation.clone(),
            SnapshotInput {
                documents: replacement.snapshot.documents.clone(),
                revision: 2,
                config_path: "mokly.config.json".into(),
                base: None,
                assets: Default::default(),
            },
        )
        .unwrap();
    assert_eq!(
        next.index.live.as_ref().unwrap().generation,
        harness.snapshot.index.live.as_ref().unwrap().generation
    );
    assert!(harness.publications.replace(next));
    harness
        .snapshot
        .documents
        .background("home/index.mobile.html")
        .unwrap();
    harness
        .publications
        .completed(&harness.snapshot, "home/index.mobile.html")
        .unwrap();
    let current = harness.publications.current();
    assert_eq!(current.index.revision, 2);
    assert!(current.completed.is_empty());
    replacement.close().await;
    harness.close().await;
}

#[tokio::test]
async fn page_and_markdown_document_responses_do_not_raise_the_revision() {
    let harness = support::Harness::new().await;
    for route in ["page/index.html", "guide/index.html"] {
        let response = harness
            .client
            .get(format!("{}/static/mokly-generated/{route}", harness.url))
            .send()
            .await
            .unwrap();
        assert_eq!(response.status(), 200);
        assert!(!response.bytes().await.unwrap().is_empty());
    }
    assert_eq!(harness.publications.current().index.revision, 1);
    assert!(harness.publications.current().completed.is_empty());
    harness.close().await;
}
