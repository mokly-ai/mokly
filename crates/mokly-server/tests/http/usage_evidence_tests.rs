//! Real graph completions replace fenced details and prove component consumers.

use std::sync::Arc;
use std::time::Duration;

use mokly_model::axes::{ColorScheme, Viewport};
use mokly_model::detail_context;
use mokly_model::public_detail::{UsageRow, VisualKind};
use mokly_model::usage::CatalogueUsage;
use mokly_server::background::{Background, UsagePass};
use mokly_server::background_capacity::FixedCapacity;
use mokly_server::diagnostics::TracingDiagnostics;
use mokly_server::publication::Publications;
use mokly_server::work::Workers;
use tokio::sync::watch;

use super::support;

#[tokio::test]
async fn on_demand_usage_and_the_background_pass_publish_complete_consumers_once() {
    let harness = support::Harness::with_edit(|root| {
        let path = root.join("specs/components/card.component.html");
        let body = std::fs::read_to_string(&path).unwrap();
        std::fs::write(
            path,
            body + "\n<ui-button mokly-instance=\"nested\" label=\"Nested\"></ui-button>\n",
        )
        .unwrap();
    })
    .await;
    assert!(harness.snapshot.completed.is_empty());
    assert!(
        harness
            .snapshot
            .details
            .values()
            .all(|detail| detail.workspace.is_none())
    );
    let mut stream = harness
        .client
        .get(format!("{}/mokly-viewer/events", harness.url))
        .send()
        .await
        .unwrap();
    assert!(String::from_utf8_lossy(&stream.chunk().await.unwrap().unwrap()).contains("id: 1\n"));
    let route = "home/index.mobile.html";
    let response = harness
        .client
        .get(format!("{}/static/mokly-generated/{route}", harness.url))
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200);
    let current = harness.wait_revision(2).await;
    assert!(String::from_utf8_lossy(&stream.chunk().await.unwrap().unwrap()).contains("id: 2\n"));
    assert_eq!(current.index.revision, 2);
    assert!(matches!(
        current.details["home"].views[0].usage,
        CatalogueUsage::Ready { .. }
    ));
    assert!(current.details["components/button"].workspace.is_none());
    assert_eq!(
        current.details["home"].views[0].document_key,
        harness.snapshot.details["home"].views[0].document_key
    );
    let (stop, receiver) = watch::channel(false);
    let pass = UsagePass {
        capacity: Arc::new(FixedCapacity(2)),
        changes: None,
        publications: harness.publications.clone(),
        work: Arc::new(Workers::new(2, Arc::new(TracingDiagnostics))),
        diagnostics: Arc::new(TracingDiagnostics),
    };
    let mut updates = harness.publications.subscribe().updates;
    let task = tokio::spawn(async move {
        pass.run(receiver).await;
    });
    let completed = tokio::time::timeout(Duration::from_secs(15), async {
        loop {
            let current = harness.publications.current();
            if current.completed.len() == current.views.len() {
                break current;
            }
            updates.recv().await.unwrap();
        }
    })
    .await
    .unwrap();
    assert_eq!(completed.index.revision, 3);
    let details = support::published_details(&completed);
    for detail in details.values() {
        detail_context::validate(detail, &completed.index, &details).unwrap();
    }
    let variant = completed.details["components/button/disabled"]
        .workspace
        .as_ref()
        .unwrap();
    assert!(variant.used_by.is_none());
    assert!(variant.affected.is_none());
    let used = details["components/button"]
        .workspace
        .as_ref()
        .unwrap()
        .used_by
        .as_ref()
        .unwrap();
    let CatalogueUsage::Ready { instances, .. } = &details["home"].views[0].usage else {
        panic!("Home usage must be ready");
    };
    let primary = instances
        .iter()
        .find(|instance| instance.id == "primary")
        .unwrap();
    assert_eq!(
        used.iter()
            .filter(|row| row.entry_path == "home")
            .cloned()
            .collect::<Vec<_>>(),
        [UsageRow {
            entry_path: "home".into(),
            entry_kind: VisualKind::Screen,
            title: "Home & account".into(),
            viewport: Viewport::Mobile,
            color_scheme: ColorScheme::Light,
            instance_key: primary.key.clone(),
            direct: true,
            removed: false,
            comparison_eligible: false,
            instances: 4,
            views: 4,
        }],
    );
    assert!(!used.iter().any(|row| row.entry_path == "components/button"));
    assert!(
        completed
            .details
            .values()
            .flat_map(|detail| &detail.views)
            .all(|view| matches!(view.usage, CatalogueUsage::Ready { .. }))
    );
    harness
        .client
        .get(format!("{}/static/mokly-generated/{route}", harness.url))
        .send()
        .await
        .unwrap();
    assert_eq!(
        harness.publications.current().index.revision,
        completed.index.revision
    );
    stop.send_replace(true);
    task.await.unwrap();
    harness.close().await;
}
