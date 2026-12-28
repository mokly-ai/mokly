//! Project lookup and selection through the CLI.

use serde_json::json;

use super::fixture::{Fixture, assert_failure};
use super::server::{Receiver, Route, target};

#[tokio::test]
async fn environment_key_finds_a_qualified_project_without_refreshing() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        targets: vec![
            target("first/shop", "/plan/first"),
            target("second/shop", "/plan/second"),
        ],
        ..Route::default()
    })
    .await;
    fixture.store_login(&receiver.origin);
    let output = fixture
        .publish(&receiver.origin)
        .env("MOKLY_TOKEN", "environment-key")
        .arg("--project=second/shop")
        .output()
        .await
        .unwrap();
    assert_failure(&output, "upload-failed");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 2);
    requests[0].assert_lookup("environment-key");
    assert_eq!(requests[1].target, "/plan/second");
    assert_eq!(
        requests[1].authorization.as_deref(),
        Some("Bearer environment-key")
    );
}

#[tokio::test]
async fn unique_slug_selects_a_project_across_workspaces() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        targets: vec![
            target("first/docs", "/plan/first"),
            target("second/shop", "/plan/second"),
        ],
        ..Route::default()
    })
    .await;
    let output = fixture
        .publish(&receiver.origin)
        .env("MOKLY_TOKEN", "environment-key")
        .arg("--project=docs")
        .output()
        .await
        .unwrap();
    assert_failure(&output, "upload-failed");
    let requests = receiver.requests();
    assert_eq!(requests.len(), 2);
    requests[0].assert_lookup("environment-key");
    assert_eq!(requests[1].target, "/plan/first");
}

#[tokio::test]
async fn root_plan_query_skips_lookup_and_warns_that_project_is_ignored() {
    let fixture = Fixture::new();
    let receiver = Receiver::start(Route {
        complete: Some(json!({})),
        ..Route::default()
    })
    .await;
    let output = fixture
        .publish(&format!("{}/?project=docs", receiver.origin))
        .env("MOKLY_TOKEN", "environment-key")
        .arg("--project=elsewhere/shop")
        .output()
        .await
        .unwrap();
    let stderr = String::from_utf8_lossy(&output.stderr);
    assert!(output.status.success(), "{stderr}");
    assert_eq!(
        stderr,
        "[mokly/warning] Mokly ignores --project with an exact Plan URL.\n"
    );
    let requests = receiver.requests();
    assert_eq!(requests.len(), 2);
    assert_eq!(requests[0].method, "POST");
    assert_eq!(requests[0].target, "/?project=docs");
    assert_eq!(
        requests[0].authorization.as_deref(),
        Some("Bearer environment-key")
    );
    assert_eq!(requests[1].target, "/complete");
}

#[tokio::test]
async fn default_receiver_uses_the_mokly_cloud_api_origin() {
    let fixture = Fixture::new();
    let proxy = Receiver::start(Route::default()).await;
    let output = fixture
        .command()
        .env("HTTPS_PROXY", &proxy.origin)
        .env("MOKLY_TOKEN", "environment-key")
        .output()
        .await
        .unwrap();
    assert_failure(&output, "publish-target-invalid");
    let requests = proxy.requests();
    assert_eq!(requests.len(), 1);
    assert_eq!(requests[0].method, "CONNECT");
    assert_eq!(requests[0].target, "api.mokly.ai:443");
    assert_eq!(requests[0].authorization, None);
}

#[tokio::test]
async fn an_explicit_key_for_a_loopback_receiver_never_reaches_a_proxy() {
    let fixture = Fixture::new();
    let publish = |endpoint: &str, proxy: &Receiver| {
        let mut command = fixture.publish(endpoint);
        command
            .env("MOKLY_TOKEN", "environment-key")
            .env("HTTP_PROXY", &proxy.origin)
            .env("HTTPS_PROXY", &proxy.origin)
            .env_remove("NO_PROXY");
        command
    };
    for (localhost, address) in [
        (true, None),
        (false, None),
        (false, Some("::1".parse().unwrap())),
    ] {
        let receiver = Receiver::start(Route {
            localhost,
            address,
            targets: vec![target("first/shop", "/plan/first")],
            complete: Some(json!({})),
            ..Route::default()
        })
        .await;
        let proxy = Receiver::start(Route::default()).await;
        let output = publish(&receiver.origin, &proxy).output().await.unwrap();
        assert_eq!(proxy.requests().len(), 0, "{}", receiver.origin);
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert!(output.status.success(), "{}: {stderr}", receiver.origin);
        let requests = receiver.requests();
        assert_eq!(requests.len(), 3, "{}", receiver.origin);
        for request in requests {
            let authorization = request.authorization.as_deref();
            assert_eq!(authorization, Some("Bearer environment-key"));
        }
        let before = receiver.connections();
        let secure = receiver.origin.replacen("http:", "https:", 1);
        let output = publish(&secure, &proxy).output().await.unwrap();
        assert_eq!(output.status.code(), Some(1), "{secure}");
        assert_eq!(proxy.requests().len(), 0, "{secure}");
        assert!(receiver.connections() > before, "{secure}");
    }
}

/// An IPv4-mapped address reaches the local receiver but is remote for publish.
#[tokio::test]
async fn a_remote_receiver_follows_the_proxy_unless_no_proxy_names_it() {
    let fixture = Fixture::new();
    for (no_proxy, proxied) in [("receiver.invalid", 1), ("::ffff:127.0.0.1", 0)] {
        let receiver = Receiver::start(Route::default()).await;
        let proxy = Receiver::start(Route::default()).await;
        let output = fixture
            .publish(&receiver.origin.replace("127.0.0.1", "[::ffff:127.0.0.1]"))
            .env("MOKLY_TOKEN", "environment-key")
            .env("HTTP_PROXY", &proxy.origin)
            .env("NO_PROXY", no_proxy)
            .output()
            .await
            .unwrap();
        assert_eq!(output.status.code(), Some(1), "{no_proxy}");
        assert_eq!(proxy.requests().len(), proxied, "{no_proxy}");
        assert_eq!(receiver.requests().len(), 1 - proxied, "{no_proxy}");
    }
}

#[tokio::test]
async fn invalid_target_choices_stop_before_build() {
    let fixture = Fixture::new();
    let shop = target("first/shop", "/plan/first");
    let other_shop = target("second/shop", "/plan/second");
    for (targets, project, reason) in [
        (vec![], None, "No project matches"),
        (
            vec![shop.clone(), other_shop.clone()],
            None,
            "More than one project matches",
        ),
        (
            vec![shop.clone(), other_shop],
            Some("shop"),
            "More than one project matches",
        ),
        (
            vec![shop.clone()],
            Some("other"),
            "No matching project has the requested name",
        ),
        (
            vec![target("first/shop", "https://elsewhere.example/plan")],
            None,
            "invalid Plan URL",
        ),
    ] {
        let receiver = Receiver::start(Route {
            targets,
            ..Route::default()
        })
        .await;
        let mut command = fixture.publish(&receiver.origin);
        command.env("MOKLY_TOKEN", "environment-key");
        if let Some(project) = project {
            command.args(["--project", project]);
        }
        let output = command.output().await.unwrap();
        assert_failure(&output, "publish-target-invalid");
        assert!(String::from_utf8_lossy(&output.stderr).contains(reason));
        assert!(output.stdout.is_empty());
        let requests = receiver.requests();
        assert_eq!(requests.len(), 1);
        requests[0].assert_lookup("environment-key");
    }
}
