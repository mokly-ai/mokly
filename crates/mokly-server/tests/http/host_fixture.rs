//! Inputs and request helpers for the hosted Serve HTTP tests.

use std::fs;
use std::path::Path;
use std::sync::Arc;

use mokly_compare::comparison_types::ComparisonResult;
use mokly_graph::types::RenderGeneration;
use mokly_model::build_state::{BuildDiagnostic, BuildStateV1, FailedView};
use mokly_model::namespace::{GENERATED_DIRECTORY, viewer};
use mokly_model::review::ReviewResultV8;
use mokly_model::review_affected::ReviewSide;
use mokly_model::routes::{comparison_generation, comparison_snapshot};
use mokly_model::snapshot::CatalogueChangeSnapshotV4;
use mokly_server::assets::File;
use mokly_server::changes::{Accepted, ChangeToken};
use mokly_server::clock::MonotonicClock;
use mokly_server::comparison_capture::SnapshotCapture;
use mokly_server::comparison_store::{Comparisons, MemoryComparisons};
use mokly_server::diagnostics::TracingDiagnostics;
use mokly_server::entropy::RandomEntropy;
use mokly_server::evidence::RenderRoute;
use mokly_server::host_origin::HostHeaders;
use mokly_server::publication::SharedPublication;
use mokly_server::shutdown::FixedLifecycle;
use reqwest::{RequestBuilder, Response};
use serde_json::{Value, json};

use super::Harness;

pub(crate) const ORIGIN: &str = "https://host.example";
pub(crate) const DOCUMENT: &str = "home/index.mobile.html";
pub(crate) const SNAPSHOT_BODY: &str = "<html><head></head><body>Before</body></html>";
const COMPARISON_ID: &str = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

pub(crate) fn copy(source: &Path, destination: &Path) {
    fs::create_dir_all(destination).unwrap();
    for entry in fs::read_dir(source).unwrap() {
        let entry = entry.unwrap();
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &destination.join(entry.file_name()));
        } else {
            fs::copy(entry.path(), destination.join(entry.file_name())).unwrap();
        }
    }
}

pub(crate) async fn hosted(edit: fn(&Path)) -> Harness {
    Harness::with_fixture(
        Arc::new(FixedLifecycle),
        edit,
        Some(HostHeaders::new(&ORIGIN.parse().unwrap()).unwrap()),
    )
    .await
}

pub(crate) fn add_reserved_attribute(root: &Path) {
    let path = root.join("specs/home.screen.html");
    let html = fs::read_to_string(&path).unwrap();
    let markup = r#"<main data-mokly-frame-probe-link="0">
      <textarea><!--mokly-ignore:start id="literal"-->Text<!--mokly-ignore:end id="literal"--></textarea>"#;
    fs::write(path, html.replace("<main>", markup)).unwrap();
}

pub(crate) fn comparison() -> String {
    comparison_generation(COMPARISON_ID)
}

pub(crate) fn snapshot() -> String {
    format!("{}{}", comparison(), snapshot_file())
}

fn snapshot_file() -> String {
    comparison_snapshot(
        ReviewSide::Before,
        &format!("{GENERATED_DIRECTORY}/{DOCUMENT}"),
    )
}

pub(crate) fn install_comparison(
    publications: &Arc<SharedPublication>,
    generation: &Arc<dyn RenderGeneration>,
) -> Arc<dyn Comparisons> {
    let store = Arc::new(MemoryComparisons::new(
        Arc::new(MonotonicClock::default()),
        Arc::new(RandomEntropy),
        Arc::new(SnapshotCapture),
        publications.clone(),
        Arc::new(TracingDiagnostics),
    ));
    store
        .install(
            accepted_comparison(generation),
            [(
                snapshot_file(),
                File {
                    bytes: SNAPSHOT_BODY.into(),
                    content_type: "TeXt/HTmL; charset=utf-8".into(),
                },
            )]
            .into(),
        )
        .unwrap();
    store
}

pub(crate) fn accepted_comparison(generation: &Arc<dyn RenderGeneration>) -> Arc<Accepted> {
    Arc::new(Accepted {
        source: None,
        cancel: Arc::new(ChangeToken::default()),
        id: COMPARISON_ID.into(),
        result: ComparisonResult {
            before: generation.clone(),
            after: generation.clone(),
            review: ReviewResultV8 {
                schema_version: 8,
                base_commit: "a".repeat(40),
                entries: Vec::new(),
                affected: Vec::new(),
                diagnostics: Vec::new(),
            },
            snapshot: CatalogueChangeSnapshotV4 {
                schema_version: 4,
                base_ref: "main".into(),
                base_commit: "a".repeat(40),
                changed_entries: Vec::new(),
                moved_entries: Vec::new(),
                removed_entries: Vec::new(),
            },
            entries: Vec::new(),
            pairing: Default::default(),
            counts: Default::default(),
            warnings: Vec::new(),
            resource_work: Default::default(),
            affected_lookups: 0,
            affected_complete: true,
        },
    })
}

pub(crate) fn url(harness: &Harness, path: &str) -> String {
    format!("{}/{path}", harness.url)
}

pub(crate) async fn get(harness: &Harness, path: &str) -> Response {
    harness.client.get(url(harness, path)).send().await.unwrap()
}

pub(crate) async fn build_state(harness: &Harness) -> BuildStateV1 {
    let response = get(harness, &viewer("build.json")).await;
    assert_eq!(response.status(), 200);
    response.json().await.unwrap()
}

pub(crate) fn refused_view(route: &RenderRoute) -> FailedView {
    FailedView {
        path: route.path.clone(),
        viewport: route.viewport,
        color_scheme: route.color_scheme,
        diagnostics: vec![BuildDiagnostic {
            code: "build-invalid".into(),
            text: format!(
                "[mokly/build-invalid] {}: data-mokly-frame-probe-link is reserved for Mokly.",
                route.route,
            ),
        }],
    }
}

pub(crate) fn render(harness: &Harness) -> RequestBuilder {
    harness
        .client
        .post(url(harness, &viewer("components/render")))
        .json(&json!({
            "entryPath": "home",
            "viewport": "mobile",
            "colorScheme": "light",
            "revision": 1,
            "pageId": "c".repeat(32),
            "overrides": {"label": {"kind": "set", "value": "Edited label"}}
        }))
}

pub(crate) async fn preview(harness: &Harness, origin: &str) -> Response {
    let response = render(harness)
        .header("origin", origin)
        .header("x-mokly-render-token", &harness.snapshot.render_token)
        .send()
        .await
        .unwrap();
    assert_eq!(response.status(), 200, "render POST from {origin}");
    let body: Value = response.json().await.unwrap();
    get(
        harness,
        body["previewUrl"].as_str().unwrap().trim_start_matches('/'),
    )
    .await
}
