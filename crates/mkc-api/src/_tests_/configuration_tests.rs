//! Public configuration answers through the API router and dispatcher.

#![allow(clippy::unwrap_used)]

use std::net::SocketAddr;
use std::sync::Arc;

use axum::Router;
use axum::body::{Body, to_bytes};
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode, header};
use mkc_auth::preview_verifier::PreviewVerifier;
use mkc_auth::service::{AuthService, PreviewSignIn};
use serde_json::{Value, json};
use unimock::Unimock;

use crate::billing::service::BillingService;
use crate::contract::response_capture::checked;
use crate::contract::response_validation::document;
use crate::dispatch::ApiDispatcher;
use crate::github::service::GitHubIntegration;
use crate::router::RouterBuilder;
use crate::views::oauth::OAuthDiscovery;

use super::contract_tests::factory;

const PATH: &str = "/v1/configuration";

#[tokio::test]
async fn configuration_is_public_and_reports_github_and_branch_sandboxes_in_production() {
    let router = router(Some(Arc::new(Unimock::new(()))), None, None, true);
    assert_eq!(
        configuration(router).await,
        json!({
            "github": true,
            "billing": false,
            "agentLogins": false,
            "branchSandboxes": true,
            "previewPassword": null
        })
    );
    assert_eq!(document()["paths"][PATH]["get"]["security"], json!([]));
}

#[tokio::test]
async fn configuration_reports_billing_and_hides_a_preview_account_without_a_verifier() {
    let router = router(
        None,
        Some(Arc::new(Unimock::new(()))),
        Some(PreviewSignIn::new("preview@mock.test".into(), None)),
        false,
    );
    assert_eq!(
        configuration(router).await,
        json!({
            "github": false,
            "billing": true,
            "agentLogins": false,
            "branchSandboxes": false,
            "previewPassword": null
        })
    );
}

#[tokio::test]
async fn configuration_reports_the_preview_account_when_a_verifier_is_configured() {
    let verifier = PreviewVerifier::parse(
        "$scrypt$ln=14,r=8,p=5$AAECAwQFBgcICQoLDA0ODw$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
    )
    .unwrap();
    let router = router(
        None,
        None,
        Some(PreviewSignIn::new(
            "reviewer@mock.test".into(),
            Some(verifier),
        )),
        false,
    );
    assert_eq!(
        configuration(router).await,
        json!({
            "github": false,
            "billing": false,
            "agentLogins": false,
            "branchSandboxes": false,
            "previewPassword": {"account": "reviewer@mock.test"}
        })
    );
}

#[tokio::test]
async fn an_unconfigured_overage_limit_route_returns_unavailable_before_decoding_json() {
    let mut request = Request::put(
        "/v1/workspaces/00000000-0000-0000-0000-000000000001/billing/agent-overage-limit",
    )
    .header(header::CONTENT_TYPE, "application/json")
    .body(Body::from("{"))
    .unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
    let response = checked(router(None, None, None, false), request).await;
    assert_eq!(response.status(), StatusCode::SERVICE_UNAVAILABLE);
    let body: Value =
        serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap();
    assert_eq!(body["error"]["reason"], "operation-unavailable");
}

#[tokio::test]
async fn an_agent_start_checks_availability_before_credential_headers() {
    for (authorization, cookie, status, reason) in [
        (
            "Bearer fixture",
            Some("mkc_session=fixture"),
            StatusCode::BAD_REQUEST,
            "validation-failed",
        ),
        (
            "Basic fixture",
            None,
            StatusCode::UNAUTHORIZED,
            "unauthenticated",
        ),
    ] {
        for (configured, expected_status, expected_reason) in [
            (
                false,
                StatusCode::SERVICE_UNAVAILABLE,
                "operation-unavailable",
            ),
            (true, status, reason),
        ] {
            let mut request =
                Request::post("/v1/projects/00000000-0000-0000-0000-000000000001/agent-branches")
                    .header(header::AUTHORIZATION, authorization)
                    .body(Body::empty())
                    .unwrap();
            if let Some(cookie) = cookie {
                request
                    .headers_mut()
                    .insert(header::COOKIE, cookie.parse().unwrap());
            }
            request
                .extensions_mut()
                .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
            let response = checked(router(None, None, None, configured), request).await;
            assert_eq!(response.status(), expected_status);
            let body: Value =
                serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap())
                    .unwrap();
            assert_eq!(body["error"]["reason"], expected_reason);
        }
    }
}

fn router(
    github: Option<Arc<dyn GitHubIntegration>>,
    billing: Option<Arc<dyn BillingService>>,
    preview_sign_in: Option<PreviewSignIn>,
    branch_sandboxes: bool,
) -> Router {
    let mut factory = factory();
    factory.billing_configured = billing.is_some();
    factory.dispatcher = Arc::new(ApiDispatcher {
        oauth_discovery: OAuthDiscovery::new("https://api.example.com", "https://app.example.com"),
        builds: Arc::new(Unimock::new(())),
        agent_sessions: Arc::new(Unimock::new(())),
        file_diffs: Arc::new(Unimock::new(())),
        branch_sandboxes,
        pull_requests: None,
        agent_logins: None,
        auth: Arc::new(AuthService {
            store: Arc::new(Unimock::new(())),
            mailer: Arc::new(Unimock::new(())),
            runtime: Arc::new(Unimock::new(())),
            origins: factory.origins.clone(),
            preview_sign_in,
        }),
        platform: Arc::new(Unimock::new(())),
        health: Arc::new(Unimock::new(())),
        viewer: Arc::new(Unimock::new(())),
        access: Arc::new(Unimock::new(())),
        preview_hash_slots: Default::default(),
        connect: Arc::new(Unimock::new(())),
        github,
        billing,
    });
    factory.build().unwrap()
}

async fn configuration(router: Router) -> Value {
    let mut request = Request::get(PATH).body(Body::empty()).unwrap();
    request
        .extensions_mut()
        .insert(ConnectInfo("127.0.0.1:1234".parse::<SocketAddr>().unwrap()));
    let response = checked(router, request).await;
    assert_eq!(response.status(), StatusCode::OK);
    assert_eq!(response.headers()[header::CACHE_CONTROL], "no-store");
    assert_eq!(response.headers()[header::CONTENT_TYPE], "application/json");
    assert_eq!(response.headers().get(header::SET_COOKIE), None);
    serde_json::from_slice(&to_bytes(response.into_body(), usize::MAX).await.unwrap()).unwrap()
}
