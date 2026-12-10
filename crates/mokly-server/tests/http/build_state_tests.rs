//! The build state route answers the views that wait for a first render and the views
//! whose newest render failed, with the headers of every JSON route.

use std::fs;
use std::io::Read;
use std::path::Path;

use flate2::read::GzDecoder;
use mokly_model::axes::ColorScheme;
use mokly_model::build_state::{BuildStateV1, FailedView, PendingView};
use mokly_model::namespace::{generated, viewer};

use super::response_headers;
use super::support::Harness;

fn url(harness: &Harness) -> String {
    format!("{}/{}", harness.url, viewer("build.json"))
}

/// Every view of the catalogue, in the order of its routes.
fn views(harness: &Harness) -> Vec<PendingView> {
    harness
        .snapshot
        .routes
        .iter()
        .map(|route| PendingView {
            path: route.path.clone(),
            viewport: route.viewport,
            color_scheme: route.color_scheme,
        })
        .collect()
}

async fn state(harness: &Harness) -> BuildStateV1 {
    let response = harness.client.get(url(harness)).send().await.unwrap();
    assert_eq!(response.status(), 200);
    response_headers::headers(&response);
    assert_eq!(
        response.headers()["content-type"],
        "application/json; charset=utf-8"
    );
    assert_eq!(response.headers()["vary"], "Accept-Encoding");
    serde_json::from_str(&response.text().await.unwrap()).unwrap()
}

#[tokio::test]
async fn each_view_waits_for_its_first_render_until_a_render_of_it_ends() {
    let harness = Harness::new().await;
    let all = views(&harness);
    assert!(all.len() > 1);
    assert_eq!(
        state(&harness).await,
        BuildStateV1 {
            schema_version: 1,
            revision: 1,
            rebuild: None,
            failed_rebuild: None,
            pending_views: all.clone(),
            failed_views: Vec::new(),
        }
    );
    let first = harness.snapshot.routes[0].route.clone();
    let document = harness
        .client
        .get(format!("{}/{}", harness.url, generated(&first)))
        .send()
        .await
        .unwrap();
    assert_eq!(document.status(), 200);
    let rendered = state(&harness).await;
    assert_eq!(rendered.pending_views, all[1..]);
    assert!(rendered.failed_views.is_empty());
    harness.close().await;
}

fn missing_anchor(root: &Path) {
    let path = root.join("specs/page.page.html");
    let html = fs::read_to_string(&path).unwrap();
    let broken = html.replace("</body>", "<a href=\"#missing\">Missing</a></body>");
    fs::write(&path, broken).unwrap();
}

#[tokio::test]
async fn a_failed_render_moves_its_view_from_pending_to_failed() {
    let harness = Harness::with_edit(missing_anchor).await;
    let page = harness
        .snapshot
        .routes
        .iter()
        .find(|route| route.path == "page")
        .unwrap()
        .route
        .clone();
    let document = harness
        .client
        .get(format!("{}/{}", harness.url, generated(&page)))
        .send()
        .await
        .unwrap();
    assert_eq!(document.status(), 500);
    let failed = state(&harness).await;
    assert_eq!(
        failed.failed_views,
        [FailedView {
            path: "page".into(),
            viewport: None,
            color_scheme: ColorScheme::Light,
            diagnostics: Vec::new(),
        }]
    );
    assert!(failed.pending_views.iter().all(|view| view.path != "page"));
    harness.close().await;
}

#[tokio::test]
async fn the_route_answers_head_and_gzip_and_refuses_other_methods() {
    let harness = Harness::new().await;
    let identity = harness.client.get(url(&harness)).send().await.unwrap();
    let length = identity.headers()["content-length"].clone();
    let body = identity.bytes().await.unwrap();
    let head = harness.client.head(url(&harness)).send().await.unwrap();
    assert_eq!(head.status(), 200);
    response_headers::headers(&head);
    assert_eq!(head.headers()["content-length"], length);
    assert!(head.bytes().await.unwrap().is_empty());
    let compressed = harness
        .client
        .get(url(&harness))
        .header("accept-encoding", "gzip")
        .send()
        .await
        .unwrap();
    assert_eq!(compressed.headers()["content-encoding"], "gzip");
    let mut decoded = Vec::new();
    GzDecoder::new(compressed.bytes().await.unwrap().as_ref())
        .read_to_end(&mut decoded)
        .unwrap();
    assert_eq!(decoded, body);
    let post = harness.client.post(url(&harness)).send().await.unwrap();
    assert_eq!(post.status(), 405);
    assert_eq!(post.headers()["allow"], "GET, HEAD");
    harness.close().await;
}
