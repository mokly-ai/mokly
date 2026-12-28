//! Publish credentials and checkout checks against a loopback receiver.

#![cfg(target_os = "linux")]

#[path = "publish_receiver/cancellation.rs"]
mod cancellation;
#[path = "publish_receiver/fixture.rs"]
mod fixture;
#[path = "publish_receiver/inputs.rs"]
mod inputs;
#[path = "publish_receiver/native_paths.rs"]
mod native_paths;
#[path = "publish_receiver/renewal.rs"]
mod renewal;
#[path = "publish_receiver/server.rs"]
mod server;
#[path = "publish_receiver/targets.rs"]
mod targets;

use std::fs;

use serde_json::json;

use fixture::{Fixture, assert_failure};
use server::{Receiver, Route, target};

#[tokio::test]
async fn explicit_token_and_plan_override_the_environment_and_saved_login() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route::default()).await;
    fixture.store_login(&receiver.origin);
    let plan = format!("{}/plan/explicit?first=a=b", receiver.origin);
    let output = fixture
        .command()
        .env("MOKLY_ENDPOINT", format!("{}/plan/env", receiver.origin))
        .env("MOKLY_TOKEN", "environment-key")
        .args(["--endpoint", &plan, "--token=explicit-key="])
        .output()
        .await
        .unwrap();
    assert_failure(&output, "upload-failed");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0].method, "POST");
    assert_eq!(requests[0].target, "/plan/explicit?first=a=b");
    assert_eq!(
        requests[0].authorization.as_deref(),
        Some("Bearer explicit-key=")
    );
}

#[tokio::test]
async fn ci_ignores_the_saved_login_and_reports_how_to_sign_in() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route::default()).await;
    fixture.store_login(&receiver.origin);
    let output = fixture
        .publish(&receiver.origin)
        .env("CI", "")
        .output()
        .await
        .unwrap();
    assert_failure(&output, "cli-invalid");
    assert_eq!(
        String::from_utf8_lossy(&output.stderr),
        "[mokly/cli-invalid] publish requires --token or MOKLY_TOKEN. Run mokly login.\n"
    );
    assert!(output.stdout.is_empty());
    assert!(receiver.requests().is_empty());
    assert_eq!(fixture.saved_refresh(&receiver.origin), "old-refresh");
}

#[tokio::test]
async fn missing_login_for_this_receiver_reports_how_to_sign_in() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route::default()).await;
    fixture.store_login("https://another.example");
    let output = fixture.publish(&receiver.origin).output().await.unwrap();
    assert_failure(&output, "cli-invalid");
    assert!(String::from_utf8_lossy(&output.stderr).contains("Run mokly login."));
    assert!(output.stdout.is_empty());
    assert!(receiver.requests().is_empty());
}

#[tokio::test]
async fn stored_login_rotates_before_lookup_and_build_and_redacts_both_pairs() {
    let fixture = Fixture::new();
    let child_evidence = fixture.check_child_environment();
    let receiver = Receiver::start(Route {
        localhost: true,
        targets: vec![target("first/shop", "/plan/first")],
        complete: Some(json!({"viewerUrl": "https://OTHER-HOST.example/catalogue"})),
        ..Route::default()
    })
    .await;
    let proxy = Receiver::start(Route::default()).await;
    fixture.store_login(&receiver.origin);
    let output = fixture
        .publish(&receiver.origin)
        .env("HTTP_PROXY", &proxy.origin)
        .env_remove("http_proxy")
        .env_remove("NO_PROXY")
        .env("PUBLISH_CHILD_EVIDENCE", &child_evidence)
        .output()
        .await
        .unwrap();
    let stdout = String::from_utf8(output.stdout).unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert_eq!(
        proxy.requests().len(),
        0,
        "the stored login bypasses the proxy"
    );
    assert!(output.status.success(), "{stdout}\n{stderr}");
    assert!(stdout.contains("Published Mokly catalogue."), "{stdout}");
    assert!(!stdout.contains("other-host.example"), "{stdout}");
    assert!(stdout.contains("[redacted]-[redacted]-[redacted]-[redacted]-[redacted]"));
    for value in [
        "old-access",
        "old-refresh",
        "new-access",
        "new-refresh",
        "other-secret",
    ] {
        assert!(
            !stdout.contains(value) && !stderr.contains(value),
            "{value}: {stdout}\n{stderr}"
        );
    }
    assert_eq!(fs::read_to_string(child_evidence).unwrap(), "clean");
    assert_eq!(fixture.saved_refresh(&receiver.origin), "new-refresh");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 5);
    requests[0].assert_discovery();
    requests[1].assert_refresh("old-refresh");
    requests[2].assert_lookup("new-access");
    assert_eq!(requests[3].target, "/plan/first");
    assert_eq!(
        requests[3].authorization.as_deref(),
        Some("Bearer new-access")
    );
    assert_eq!(requests[4].target, "/complete");
    assert_eq!(
        requests[4].authorization.as_deref(),
        Some("Bearer new-access")
    );
}

#[tokio::test]
async fn refresh_refusal_stops_before_lookup_or_build() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        refuse_refresh: true,
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let output = fixture.publish(&receiver.origin).output().await.unwrap();
    assert_failure(&output, "login-failed");
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(
        stderr.contains("Login refresh failed (invalid_grant)."),
        "{stderr}"
    );
    assert!(!stderr.contains("old-refresh"));
    assert!(output.stdout.is_empty());
    let requests = receiver.requests();
    assert_eq!(requests.len(), 2);
    requests[0].assert_discovery();
    requests[1].assert_refresh("old-refresh");
}

#[tokio::test]
async fn dirty_checkout_stops_before_discovery() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route::default()).await;
    fixture.store_login(&receiver.origin);
    fs::write(fixture.root().join("old-refresh.txt"), "dirty").unwrap();
    let output = fixture.publish(&receiver.origin).output().await.unwrap();
    assert_failure(&output, "git-uncommitted");
    assert!(String::from_utf8_lossy(&output.stderr).contains("[redacted].txt"));
    assert!(receiver.requests().is_empty());
}

#[tokio::test]
async fn checkout_change_after_lookup_stops_before_plan() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        targets: vec![target("first/shop", "/plan/first")],
        change_at_lookup: Some(fixture.root().join("changed.txt")),
        ..Route::default()
    })
    .await;
    let output = fixture
        .publish(&receiver.origin)
        .env("MOKLY_TOKEN", "environment-key")
        .output()
        .await
        .unwrap();
    assert_failure(&output, "git-uncommitted");
    let stdout = String::from_utf8(output.stdout).unwrap();
    let stderr = String::from_utf8(output.stderr).unwrap();
    assert!(stdout.contains("Mokly publish build: "));
    assert!(stderr.contains("changed.txt"));
    let requests = receiver.requests();
    assert_eq!(requests.len(), 1);
    requests[0].assert_lookup("environment-key");
}
