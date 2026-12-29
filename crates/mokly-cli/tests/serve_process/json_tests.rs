//! Observe Serve's JSON states and plain diagnostics from the real binary.

use std::net::SocketAddr;

use mokly_model::namespace::{generated, viewer};
use rustix::process::{Pid, Signal, kill_process};
use serde_json::Value;
use tempfile::TempDir;
use tokio::io::{AsyncBufReadExt, AsyncReadExt, BufReader};

use super::cache::Cache;
use super::fixture;
use super::html::write;

#[tokio::test]
async fn json_serve_reports_readiness_and_a_normal_signal_stop() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    fixture::prepare(root.path());
    write(
        root.path(),
        "specs/reserved.screen.html",
        "---\ntitle: Reserved\n---\n<p data-mokly-frame-probe>Reserved</p>",
    );
    let mut child = fixture::command(
        root.path(),
        &cache,
        "json",
        &[
            "serve",
            "--no-watch",
            "--port",
            "0",
            "--host-origin",
            "https://host.example",
        ],
    )
    .env("CI", "1")
    .env("FORCE_COLOR", "1")
    .spawn()
    .unwrap();
    let mut stdout = BufReader::new(child.stdout.take().unwrap());
    let mut listening = String::new();
    stdout.read_line(&mut listening).await.unwrap();
    assert!(
        listening.len() <= 1024,
        "a report line, LF included, must fit 1,024 bytes: {listening:?}"
    );
    let line: Option<Value> = serde_json::from_str(&listening).ok();
    assert_eq!(
        line.as_ref().and_then(|value| value["state"].as_str()),
        Some("listening"),
        "first stdout line: {listening:?}"
    );
    let url = line.as_ref().unwrap()["url"].as_str().unwrap();
    let address: SocketAddr = url.strip_prefix("http://").unwrap().parse().unwrap();
    assert!(address.ip().is_loopback());
    assert_ne!(address.port(), 0);
    assert_eq!(
        listening,
        format!("{{\"state\":\"listening\",\"url\":\"{url}\"}}\n")
    );

    let mut ready = String::new();
    stdout.read_line(&mut ready).await.unwrap();
    assert_eq!(ready, "{\"state\":\"ready\"}\n");
    let client = reqwest::Client::builder().no_proxy().build().unwrap();
    let index = client
        .get(format!("{url}/{}", viewer("index.json")))
        .send()
        .await
        .unwrap();
    assert_eq!(index.status(), 200);
    let reserved = client
        .get(format!("{url}/{}", generated("reserved/index.mobile.html")))
        .send()
        .await
        .unwrap();
    assert_eq!(reserved.status(), 500);

    let pid = Pid::from_raw(i32::try_from(child.id().unwrap()).unwrap()).unwrap();
    kill_process(pid, Signal::TERM).unwrap();
    let output = child.wait_with_output().await.unwrap();
    let mut remaining = String::new();
    stdout.read_to_string(&mut remaining).await.unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(output.status.code(), Some(0), "{stderr}");
    assert_eq!(remaining, "{\"state\":\"stopped\"}\n");
    assert!(
        stderr
            .lines()
            .any(|line| line == format!("Mokly listening at {url}")),
        "{stderr}"
    );
    assert!(stderr.lines().any(|line| line == "[mokly/build-invalid] reserved/index.mobile.html: data-mokly-frame-probe is reserved for Mokly."), "{stderr}");
    assert!(!stderr.contains('\x1b'), "{stderr}");
}

#[tokio::test]
async fn json_serve_only_reports_failures_after_option_validation() {
    let root = TempDir::new().unwrap();
    let cache = Cache::new();
    for (args, sidecars, timeout, expected_stdout, diagnostic) in [
        (
            vec!["serve", "--config", "missing.json"],
            "1",
            "10000",
            "{\"state\":\"failed\"}\n",
            "config-invalid",
        ),
        (
            vec!["--config", "missing.json"],
            "1",
            "10000",
            "{\"state\":\"failed\"}\n",
            "config-invalid",
        ),
        (vec!["--no-watch"], "0", "10000", "", "cli-invalid"),
        (vec!["serve"], "1", "0", "", "cli-invalid"),
        (
            vec!["serve", "--port=not-a-port"],
            "1",
            "10000",
            "",
            "cli-invalid",
        ),
        (
            vec!["build", "--config", "missing.json"],
            "1",
            "10000",
            "Loading configuration…\n",
            "config-invalid",
        ),
    ] {
        let output = fixture::command(root.path(), &cache, "json", &args)
            .env("MOKLY_SIDECARS", sidecars)
            .env("MOKLY_SIDECAR_TIMEOUT_MS", timeout)
            .output()
            .await
            .unwrap();
        let stderr = String::from_utf8(output.stderr).unwrap();
        assert_eq!(output.status.code(), Some(1), "{args:?}: {stderr}");
        assert_eq!(
            output.stdout,
            expected_stdout.as_bytes(),
            "{args:?}: {stderr}"
        );
        assert!(
            stderr.starts_with(&format!("[mokly/{diagnostic}] ")),
            "{args:?}: {stderr}"
        );
    }
}
