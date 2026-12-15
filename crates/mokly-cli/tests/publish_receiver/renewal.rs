//! Repeat the upload with a rotated login when the receiver rejects its first token.

use serde_json::json;

use super::fixture::{Fixture, assert_failure};
use super::server::{Receiver, Route, target};

#[tokio::test]
async fn stored_login_refreshes_once_and_restarts_at_plan() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        targets: vec![target("first/docs", "/plan/docs")],
        complete: Some(json!({})),
        refuse_plan_with: vec!["Bearer new-access"],
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let output = fixture.publish(&receiver.origin).output().await.unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{stderr}");
    let stdout = String::from_utf8_lossy(&output.stdout);
    assert_eq!(stdout.matches("Mokly publish build: ").count(), 1);
    assert!(stdout.contains("Published Mokly catalogue."));
    assert_eq!(fixture.saved_refresh(&receiver.origin), "retry-refresh");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 8);
    requests[0].assert_discovery();
    requests[1].assert_refresh("old-refresh");
    requests[2].assert_lookup("new-access");
    assert_eq!(requests[3].target, "/plan/docs");
    assert_eq!(
        requests[3].authorization.as_deref(),
        Some("Bearer new-access")
    );
    requests[4].assert_discovery();
    requests[5].assert_refresh("new-refresh");
    assert_eq!(requests[6].target, "/plan/docs");
    assert_eq!(
        requests[6].authorization.as_deref(),
        Some("Bearer retry-access")
    );
    assert_eq!(requests[7].target, "/complete");
    assert_eq!(
        requests[7].authorization.as_deref(),
        Some("Bearer retry-access")
    );
}

#[tokio::test]
async fn second_plan_refusal_reports_how_to_sign_in() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        refuse_plan_with: vec!["Bearer new-access", "Bearer retry-access"],
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let plan = format!("{}/plan/docs", receiver.origin);
    let output = fixture.publish(&plan).output().await.unwrap();
    assert_failure(&output, "upload-unauthorized");
    assert_eq!(
        String::from_utf8_lossy(&output.stderr),
        "[mokly/upload-unauthorized] The catalogue upload was not authorized. Run mokly login and check repository access.\n"
    );
    let requests = receiver.requests();
    assert_eq!(requests.len(), 6);
    requests[4].assert_refresh("new-refresh");
    assert_eq!(requests[5].target, "/plan/docs");
    assert_eq!(
        requests[5].authorization.as_deref(),
        Some("Bearer retry-access")
    );
}

#[tokio::test]
async fn expired_upload_after_login_refresh_cannot_start_a_third_plan() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        complete: Some(json!({})),
        complete_status: Some(410),
        refuse_plan_with: vec!["Bearer new-access"],
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let plan = format!("{}/plan/docs", receiver.origin);
    let output = fixture.publish(&plan).output().await.unwrap();
    assert_failure(&output, "upload-failed");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 7);
    assert_eq!(requests[5].target, "/plan/docs");
    assert_eq!(requests[6].target, "/complete");
}
