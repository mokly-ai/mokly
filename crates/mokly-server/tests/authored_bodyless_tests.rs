//! An authored answer without a body needs no temporary storage.
//!
//! The one test of this binary owns the temporary folder of the process.

use std::fs;
use std::path::Path;

use mokly_model::namespace::generated;
use mokly_server::publication::PublicationWriter;
use reqwest::header::{ACCEPT_ENCODING, HeaderMap, IF_NONE_MATCH};
use reqwest::{Method, Response, StatusCode};
use sha2::{Digest, Sha256};

#[expect(dead_code, reason = "the bodyless test uses the native HTTP fixture")]
#[path = "http/support.rs"]
mod support;

use support::Harness;

fn etag(bytes: &[u8]) -> String {
    let hash: String = Sha256::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    format!("\"{hash}\"")
}

fn fixture(root: &Path) {
    fs::write(root.join("specs/assets/data.json"), br#"{"side":"one"}"#).unwrap();
    let screen = root.join("specs/home.screen.html");
    let mut document = fs::read_to_string(&screen).unwrap();
    document.push_str("\n<img src=\"../../specs/assets/data.json\" alt=\"Data\">");
    fs::write(screen, document).unwrap();
}

async fn send(harness: &Harness, method: Method, file: &str, headers: &[(&str, &str)]) -> Response {
    let url = format!("{}/static/specs/assets/{file}", harness.url);
    let request = harness.client.request(method, url);
    headers
        .iter()
        .fold(request, |request, (name, value)| {
            request.header(*name, *value)
        })
        .send()
        .await
        .unwrap()
}

async fn reach(harness: &Harness) {
    let screen = format!("{}/{}", harness.url, generated("home/index.mobile.html"));
    let screen = harness.client.get(screen).send().await.unwrap();
    assert_eq!(screen.status(), StatusCode::OK);
}

fn without_date(headers: &HeaderMap) -> HeaderMap {
    let mut headers = headers.clone();
    headers.remove("date");
    headers
}

#[tokio::test]
async fn head_and_unchanged_requests_need_no_temporary_storage() {
    let harness = Harness::with_edit(fixture).await;
    reach(&harness).await;
    let mut files = Vec::new();
    for (file, coding) in [
        ("public.svg", "gzip"),
        ("data.json", "identity"),
        ("data.json", "gzip"),
    ] {
        let response = send(&harness, Method::GET, file, &[("accept-encoding", coding)]).await;
        assert_eq!(response.status(), StatusCode::OK, "{file} {coding}");
        let headers = without_date(response.headers());
        let tag = etag(&response.bytes().await.unwrap());
        assert_eq!(headers["etag"], tag, "{file} {coding}");
        files.push((file, coding, headers, tag));
    }
    let missing = harness.root.path().join("no-temporary-folder");
    tempfile::env::override_temp_dir(&missing).unwrap();

    for records in ["known", "new"] {
        if records == "new" {
            assert!(harness.publications.replace(harness.replacement()));
            reach(&harness).await;
        }
        for (file, coding, headers, tag) in &files {
            let case = format!("{file} {coding} {records}");
            let accept = (ACCEPT_ENCODING.as_str(), *coding);
            let head = send(&harness, Method::HEAD, file, &[accept]).await;
            assert_eq!(head.status(), StatusCode::OK, "{case}");
            assert_eq!(without_date(head.headers()), *headers, "{case}");
            for method in [Method::GET, Method::HEAD] {
                let condition = (IF_NONE_MATCH.as_str(), tag.as_str());
                let unchanged = send(&harness, method, file, &[accept, condition]).await;
                assert_eq!(unchanged.status(), StatusCode::NOT_MODIFIED, "{case}");
                assert_eq!(unchanged.headers()["etag"], *tag, "{case}");
            }
        }
    }

    let edited = br#"{"side":"two"}"#;
    fs::write(harness.root.path().join("specs/assets/data.json"), edited).unwrap();
    let head = send(&harness, Method::HEAD, "data.json", &[]).await;
    assert_eq!(head.status(), StatusCode::OK);
    assert_eq!(head.headers()["etag"], etag(edited));

    let body = send(&harness, Method::GET, "data.json", &[]).await;
    assert_eq!(body.status(), StatusCode::INTERNAL_SERVER_ERROR);
    harness.close().await;
}
