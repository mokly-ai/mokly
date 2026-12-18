//! The hosted background pass publishes refusals and retries them after replacement.

use std::sync::Arc;

use mokly_catalogue::diagnostic::{Warning, WarningSubject};
use mokly_model::build_state::{FailedView, PendingView};
use mokly_model::fixed;
use mokly_model::message_text::MessageText;
use mokly_model::usage::CatalogueUsage;
use mokly_server::background::{Background, UsagePass};
use mokly_server::background_capacity::FixedCapacity;
use mokly_server::evidence::RenderRoute;
use mokly_server::publication::{PublicationWriter, Publications};
use mokly_server::snapshot::Snapshot;
use mokly_server::work::Workers;
use tokio::sync::watch;

use super::support::Harness;
use super::support::host_fixture::{add_reserved_attribute, build_state, hosted, refused_view};
use super::support::host_output::Event;

#[path = "host_verdict_tests.rs"]
mod host_verdict_tests;

fn refused_path(path: &str) -> bool {
    matches!(path, "home" | "home/hidden")
}

fn refused_routes(snapshot: &Snapshot) -> impl Iterator<Item = &RenderRoute> {
    snapshot
        .routes
        .iter()
        .filter(|route| refused_path(&route.path))
}

fn refused_views(snapshot: &Snapshot) -> Vec<FailedView> {
    refused_routes(snapshot).map(refused_view).collect()
}

async fn run_pass(harness: &Harness) -> Arc<Snapshot> {
    let revision = harness.publications.current().index.revision + 1;
    let (stop, receiver) = watch::channel(false);
    let pass = UsagePass {
        capacity: Arc::new(FixedCapacity(2)),
        changes: None,
        publications: harness.publications.clone(),
        work: Arc::new(Workers::new(2, harness.host_output.clone())),
        diagnostics: harness.host_output.clone(),
    };
    let task = tokio::spawn(async move { pass.run(receiver).await });
    let completed = harness.wait_revision(revision).await;
    stop.send_replace(true);
    task.await.unwrap();
    assert_eq!(completed.completed.len(), completed.views.len());
    completed
}

#[tokio::test]
async fn hosted_background_refusals_publish_unavailable_usage_and_report_warnings_first() {
    let harness = hosted(add_reserved_attribute).await;
    let completed = run_pass(&harness).await;
    let home_usage: Vec<_> = completed.details["home"]
        .views
        .iter()
        .map(|view| &view.usage)
        .collect();
    assert_eq!(home_usage, [&CatalogueUsage::Unavailable; 4]);
    for component in &completed.index.components {
        let path = &component.fields().entry.path;
        let consumers = completed.details[path]
            .workspace
            .as_ref()
            .and_then(|workspace| workspace.used_by.as_ref());
        assert!(
            consumers
                .into_iter()
                .flatten()
                .all(|consumer| consumer.entry_path != "home"),
            "{path} has an unproven home consumer"
        );
    }
    let state = build_state(&harness).await;
    assert!(state.pending_views.is_empty());
    assert_eq!(state.failed_views, refused_views(&completed));

    let events = harness.host_output.events();
    let failures: Vec<_> = events
        .iter()
        .enumerate()
        .filter_map(|(index, event)| match event {
            Event::Failure(text) => Some((index, text)),
            Event::Warnings { .. } => None,
        })
        .collect();
    assert_eq!(failures.len(), state.failed_views.len());
    for (route, (index, text)) in refused_routes(&completed).zip(failures) {
        assert_eq!(
            text,
            &format!(
                "[mokly-server/frame_probe] [mokly-static] {}: [mokly-static/frame_probe] data-mokly-frame-probe-link is reserved for Mokly.",
                route.route,
            )
        );
        let previous = index
            .checked_sub(1)
            .and_then(|previous| events.get(previous));
        let Some(Event::Warnings { warnings, failed }) = previous else {
            panic!("{} must report warnings before its refusal", route.route);
        };
        assert!(
            *failed,
            "{} reported its warnings as a success",
            route.route
        );
        assert!(
            warnings.contains(&Warning {
                code: "marker-in-raw-text",
                subject: WarningSubject::Route(route.route.clone()),
                message: MessageText::from(fixed!("marker in raw text <"))
                    .input("textarea")
                    .fixed(fixed!("> is ignored")),
            })
        );
    }
    harness.close().await;
}

#[tokio::test]
async fn a_rebuild_leaves_refused_views_pending_until_the_next_background_pass() {
    let harness = hosted(add_reserved_attribute).await;
    let completed = run_pass(&harness).await;
    let next = harness.project_replacement(harness.generation.clone());
    assert_eq!(next.document_keys, completed.document_keys);
    assert!(harness.publications.replace(next));

    let state = build_state(&harness).await;
    let pending: Vec<_> = state
        .pending_views
        .into_iter()
        .filter(|view| refused_path(&view.path))
        .collect();
    let expected: Vec<_> = refused_routes(&completed)
        .map(|route| PendingView {
            path: route.path.clone(),
            viewport: route.viewport,
            color_scheme: route.color_scheme,
        })
        .collect();
    assert_eq!(pending, expected);
    assert!(state.failed_views.is_empty());

    let completed = run_pass(&harness).await;
    let state = build_state(&harness).await;
    assert!(state.pending_views.is_empty());
    assert_eq!(state.failed_views, refused_views(&completed));
    harness.close().await;
}
