//! Probe recovery restores complete Changes workspaces or withdraws Changes.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_compare::error::Error;
use mokly_graph::error::GraphError;
use mokly_model::namespace::{generated, viewer};
use mokly_model::public_metadata::ChangesStatus;
use mokly_model::usage::CatalogueUsage;
use mokly_server::changes::{ChangeCancellation, ChangeProgress, ChangeSource};
use mokly_server::error::{Result, ServerError};
use mokly_server::publication::Publications;
use mokly_server::snapshot::Snapshot;
use serde_json::{Value, json};
use tokio::sync::broadcast::error::TryRecvError;

use super::{
    DOCUMENT, Harness, assert_home_consumer, assert_no_consumer_lists, build_state, get,
    refused_view, run_pass, switching_host, usage,
};

#[path = "host_recovery_fixture.rs"]
mod host_recovery_fixture;

use self::host_recovery_fixture::{COMPONENT, ready_changes};

async fn recover(harness: &Harness, before: &Snapshot, refuse: &AtomicBool) -> Arc<Snapshot> {
    refuse.store(false, Ordering::SeqCst);
    assert_eq!(get(harness, &generated(DOCUMENT)).await.status(), 200);
    let settled = before.documents.usage(DOCUMENT);
    assert!(matches!(settled, Some(CatalogueUsage::Ready { .. })));
    let recovered = harness.wait_revision(before.index.revision + 1).await;
    assert_eq!(recovered.index.revision, before.index.revision + 1);
    assert_eq!(usage(&recovered), &settled.unwrap());
    assert_home_consumer(&recovered);
    recovered
}

/// Returns the workspace of the family entry at `path` in a detail file.
fn entry_workspace<'a>(family: &'a Value, path: &str) -> &'a Value {
    let entries = family["entries"].as_array().unwrap();
    let entry = entries.iter().find(|entry| entry["path"] == path);
    &entry.unwrap_or_else(|| panic!("no entry {path}"))["workspace"]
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
    let before = ready_changes(&harness, &refused, None, None);
    let recovered = recover(&harness, &before, &refuse).await;
    assert_eq!(recovered.index.changes_status, ChangesStatus::Ready);

    let home: Value = get(&harness, &viewer("entries/home.json"))
        .await
        .json()
        .await
        .unwrap();
    let component: Value = get(&harness, &viewer("entries/components/button.json"))
        .await
        .json()
        .await
        .unwrap();
    let revision = json!(recovered.index.revision);
    assert_eq!(home["revision"], revision);
    assert_eq!(component["revision"], revision);
    let workspace = entry_workspace(&home, "home");
    assert_eq!(workspace["comparisonEligible"], true);
    assert_eq!(
        workspace["relatedComponents"],
        json!([{ "path": COMPONENT, "title": "Button" }])
    );
    let inputs = workspace["inputChanges"].as_array().unwrap();
    assert_eq!(inputs.len(), 1);
    assert_eq!(inputs[0]["instanceId"], "primary");
    assert_eq!(inputs[0]["before"]["label"], json!(["string", "Before"]));
    assert_eq!(
        inputs[0]["after"]["label"],
        json!(["string", "<Save & \"go\">"])
    );
    let affected = component["affected"].as_array().unwrap();
    assert_eq!(affected.len(), 1);
    assert_eq!(affected[0]["entryPath"], "home");
    assert_eq!(affected[0]["comparisonEligible"], true);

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
async fn a_failed_base_usage_read_reports_the_error_and_withdraws_changes_on_recovery() {
    let (harness, _generation, refuse) = switching_host(true).await;
    let refused = run_pass(&harness).await;
    let report = Arc::new(RecoveryReport::default());
    let path = Path::new("specs/home.screen.html");
    let before = ready_changes(
        &harness,
        &refused,
        Some(GraphError::InputsChanged { path: path.into() }),
        Some(report.clone()),
    );
    assert_eq!(before.index.changes_status, ChangesStatus::Ready);
    let recovered = recover(&harness, &before, &refuse).await;
    assert_eq!(recovered.index.changes_status, ChangesStatus::Unavailable);
    assert!(recovered.changes.is_none());
    assert!(recovered.index.comparison_url.0.is_none());
    harness.close().await;
    assert_eq!(report.0.lock().unwrap().as_slice(), [path]);
}

#[derive(Default)]
struct RecoveryReport(Mutex<Vec<PathBuf>>);

impl ChangeSource for RecoveryReport {
    fn references(&self, _cancel: Arc<dyn ChangeCancellation>) -> Result<String> {
        unreachable!("the test supplies an already accepted Changes result")
    }

    fn classify(
        &self,
        _cancel: Arc<dyn ChangeCancellation>,
        _progress: Arc<dyn ChangeProgress>,
        _merge_base: &str,
    ) -> Result<ComparisonResult> {
        unreachable!("the test supplies an already accepted Changes result")
    }

    fn finished(
        &self,
        result: std::result::Result<&ComparisonResult, &ServerError>,
        _elapsed: Duration,
    ) {
        let Err(ServerError::Comparison { source }) = result else {
            panic!("expected a typed comparison error, got {result:?}");
        };
        let Error::Graph {
            source: GraphError::InputsChanged { path },
        } = source.as_ref()
        else {
            panic!("expected the base input error, got {source:?}");
        };
        self.0.lock().unwrap().push(path.clone());
    }
}
