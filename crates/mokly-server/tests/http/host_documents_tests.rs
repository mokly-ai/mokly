//! Hosted framing policy and probe delivery at document boundaries.

use std::fs;
use std::path::Path;

use mokly_catalogue::html_input::DeliveredHtml;
use mokly_html::parse;
use mokly_html::tree::{self, Node};
use mokly_model::namespace::{generated, viewer};
use mokly_model::usage::CatalogueUsage;
use reqwest::Response;
use serde_json::{Value, json};

use super::support::Harness;
use super::support::host_fixture::{
    DOCUMENT, SNAPSHOT_BODY, add_reserved_attribute, build_state, get, hosted, preview,
    refused_view, render, snapshot, url,
};
use super::support::host_output::Event;

const PROBE: &str = "<template data-mokly-frame-probe=\"\">";
const PROBE_SCRIPT: &str = "<script src=\"/mokly-viewer/client/frame-probe.js\"></script>";
const AUTHORED: &str = "<p>Authored document</p>";
const AUTHORED_IMAGE: &str = r#"<svg xmlns="http://www.w3.org/2000/svg"/>"#;

fn framing(response: &Response, expected: Option<&str>, path: &str) {
    assert_eq!(response.status(), 200, "{path}");
    policy(response, expected, path);
}

fn policy(response: &Response, expected: Option<&str>, path: &str) {
    assert_eq!(
        response
            .headers()
            .get("content-security-policy")
            .and_then(|value| value.to_str().ok()),
        expected,
        "{path}"
    );
}

#[tokio::test]
async fn hosted_html_has_frame_ancestors_and_other_responses_do_not() {
    let harness = hosted(add_authored_document).await;
    let csp = Some("frame-ancestors 'self' https://host.example");
    framing(&preview(&harness, &harness.url).await, csp, "preview");
    for path in [
        String::new(),
        "index.html".into(),
        "404.html".into(),
        "view/home/".into(),
        generated(DOCUMENT),
        snapshot(),
    ] {
        framing(&get(&harness, &path).await, csp, &path);
    }
    for (path, expected, body) in [
        ("static/specs/assets/authored.html", csp, AUTHORED),
        ("static/specs/assets/authored.svg", None, AUTHORED_IMAGE),
    ] {
        let stored = get(&harness, path).await;
        framing(&stored, expected, path);
        let unchanged = harness
            .client
            .get(url(&harness, path))
            .header("if-none-match", &stored.headers()["etag"])
            .send()
            .await
            .unwrap();
        assert_eq!(unchanged.status(), 304, "{path}");
        policy(&unchanged, expected, &format!("unchanged {path}"));
        assert_eq!(unchanged.headers().get("content-type"), None, "{path}");
        assert_eq!(stored.text().await.unwrap(), body);
    }
    for path in [viewer("index.json"), viewer("client/frame-probe.js")] {
        framing(&get(&harness, &path).await, None, &path);
    }
    harness.close().await;
}

fn add_authored_document(root: &Path) {
    fs::write(root.join("specs/assets/authored.html"), AUTHORED).unwrap();
    fs::write(root.join("specs/assets/authored.svg"), AUTHORED_IMAGE).unwrap();
    let path = root.join("specs/home.screen.html");
    let html = fs::read_to_string(&path).unwrap();
    let reference = r#"<iframe src="../../specs/assets/authored.html"></iframe><img src="../../specs/assets/authored.svg" alt=""></main>"#;
    fs::write(path, html.replace("</main>", reference)).unwrap();
}

fn check_probe(html: &str, source: &str) {
    let (before, rest) = html.split_once(PROBE).unwrap_or_default();
    assert!(
        before.contains("<head>"),
        "{source}: probe template must be in head"
    );
    let (metadata, after) = rest.split_once("</template>").unwrap();
    assert!(
        !before.contains("</head>"),
        "{source}: probe template must be in head"
    );
    assert!(
        after
            .split_once("</head>")
            .unwrap()
            .0
            .contains(PROBE_SCRIPT),
        "{source}: probe script must be in head"
    );
    let nodes = parse::html(DeliveredHtml::fragment(metadata));
    let text: String = tree::walk(&nodes)
        .filter_map(|node| match node {
            Node::Text(text) => Some(text.as_str()),
            _ => None,
        })
        .collect();
    let actual: Value = serde_json::from_str(&text).unwrap();
    let primary = "9044717ea526e19b0b3e5da83922479062ae2b472f527709917678cc6822e238";
    let escaped = "cf89b04d6de5f189ee02caae7f6f29ae566238380e6af444aa4515ce0f3a13c0";
    let card = "04d18a64e115b0260147c48d798a705df2b16127a80ffc765bced9f28e09ad0f";
    let slot_action = "feb92f82bf38485d98b5b0912c7fec31c3eda4283d80ea4ade27c33e09577d84";
    assert_eq!(
        actual,
        json!({
            "ranges": [
                [primary, null],
                [escaped, null],
                [card, null],
                [null, 2],
                [null, 2],
                [slot_action, 4],
                [null, 2],
                [slot_action, 6]
            ],
            "links": [
                {"screenPath":"guide","fragment":"guide","target":{"kind":"self"}},
                {"screenPath":"page","fragment":"summary","target":{"kind":"self"}}
            ]
        }),
        "{source}: probe map"
    );
}

#[tokio::test]
async fn the_probe_is_only_in_hosted_current_documents_and_previews() {
    let harness = hosted(|_| {}).await;
    let doc = generated(DOCUMENT);
    let edited = preview(&harness, &harness.url).await;
    assert_eq!(edited.status(), 200);
    let html = edited.text().await.unwrap();
    assert!(html.contains("Edited label"));
    check_probe(&html, "preview");
    let current = get(&harness, &doc).await;
    assert_eq!(current.status(), 200);
    check_probe(&current.text().await.unwrap(), "current document");
    let comparison = get(&harness, &snapshot()).await;
    assert_eq!(comparison.status(), 200);
    assert_eq!(comparison.text().await.unwrap(), SNAPSHOT_BODY);
    assert!(
        !get(&harness, "")
            .await
            .text()
            .await
            .unwrap()
            .contains(PROBE)
    );
    harness.close().await;

    let harness = Harness::with_edit(add_reserved_attribute).await;
    for response in [
        preview(&harness, &harness.url).await,
        get(&harness, &doc).await,
    ] {
        framing(&response, None, "without host origin");
        let html = response.text().await.unwrap();
        assert!(!html.contains(PROBE));
        assert!(!html.contains(PROBE_SCRIPT));
        assert!(html.contains(r#"data-mokly-frame-probe-link="0""#));
    }
    harness.close().await;
}

#[tokio::test]
async fn a_reserved_probe_attribute_fails_hosted_document_and_preview_requests() {
    let harness = hosted(add_reserved_attribute).await;
    let preview = render(&harness)
        .header("origin", &harness.url)
        .header("x-mokly-render-token", &harness.snapshot.render_token)
        .send()
        .await
        .unwrap();
    assert_eq!(preview.status(), 422, "preview render");
    let body: Value = preview.json().await.unwrap();
    assert_eq!(body["code"], "render-failed");
    let current = get(&harness, &generated(DOCUMENT)).await;
    assert_eq!(current.status(), 500, "current document");
    let body: Value = current.json().await.unwrap();
    assert_eq!(body["code"], "render-failed");
    assert_refused_document(&harness).await;
    harness.close().await;
}

async fn assert_refused_document(harness: &Harness) {
    let completed = harness.wait_revision(2).await;
    let route = &completed.views[DOCUMENT];
    let view = completed.details[&route.path]
        .views
        .iter()
        .find(|view| {
            Some(view.viewport) == route.viewport && view.color_scheme == route.color_scheme
        })
        .unwrap();
    assert_eq!(view.usage, CatalogueUsage::Unavailable);
    assert_eq!(
        build_state(harness).await.failed_views,
        [refused_view(route)]
    );
}

#[tokio::test]
async fn each_hosted_request_of_a_refused_view_fails_and_keeps_its_failure() {
    let harness = hosted(add_reserved_attribute).await;
    let paths = [generated(DOCUMENT), generated(DOCUMENT)];
    for path in &paths {
        let response = get(&harness, path).await;
        assert_eq!(response.status(), 500, "{path}");
        let body: Value = response.json().await.unwrap();
        assert_eq!(body["code"], "render-failed", "{path}");
        assert_refused_document(&harness).await;
    }
    let output = harness.host_output.clone();
    harness.close().await;
    let failures: Vec<_> = output
        .events()
        .into_iter()
        .filter_map(|event| match event {
            Event::Failure(text) => Some(text),
            Event::Warnings { .. } => None,
        })
        .collect();
    let refusal = format!(
        "[mokly-server/frame_probe] [mokly-static] {DOCUMENT}: [mokly-static/frame_probe] data-mokly-frame-probe-link is reserved for Mokly."
    );
    assert_eq!(
        failures,
        vec![refusal; paths.len()],
        "each refused request prints its refusal once"
    );
}
