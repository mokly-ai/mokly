//! Login credential validation through the HTTP and OpenAPI boundaries.

use axum::body::Body;
use axum::http::{Method, header};
use serde_json::{Value, json};

use crate::agent_sessions::tests::support::{Reader, get, request};
use crate::contract::response_validation::validator_at;

use super::{ACCOUNT, ENDPOINT, KEY, TOKEN, fixture, item, put, remove, workspace};

#[tokio::test]
async fn login_put_rejects_invalid_credential_fields_and_accepts_the_byte_limits() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let target = item(ACCOUNT);
    let url = format!("{ENDPOINT}/");
    let within_limit = format!("{}{}", url, "a".repeat(2048 - url.len()));
    let key = "~".repeat(4096);
    let body = json!({"kind":"endpoint","url":within_limit,"apiKey":key});
    assert_eq!(
        fixture
            .response(put(Reader::Owner, &target, &body), 200)
            .await,
        json!({"agent":"claude","kind":"endpoint","state":"ready"})
    );
    for body in [
        json!({"kind":"api-key","apiKey":""}),
        json!({"kind":"api-key","apiKey":"x".repeat(4097)}),
        json!({"kind":"api-key","apiKey":"not visible"}),
        json!({"kind":"api-key","apiKey":"not\tvisible"}),
        json!({"kind":"api-key","apiKey":"noté"}),
        json!({"kind":"endpoint","url":format!("{within_limit}a"),"apiKey":KEY}),
        json!({"kind":"endpoint","url":format!("{within_limit}é"),"apiKey":KEY}),
        json!({"kind":"endpoint","url":ENDPOINT}),
        json!({"kind":"api-key","apiKey":KEY,"url":ENDPOINT}),
        json!({"kind":"subscription","apiKey":KEY}),
        json!({"kind":"subscription","token":""}),
        json!({"kind":"subscription","token":"x".repeat(4097)}),
        json!({"kind":"subscription","token":"not visible"}),
        json!({"kind":"subscription","token":"not\tvisible"}),
        json!({"kind":"subscription","token":"noté"}),
        json!({"kind":"subscription","token":TOKEN,"apiKey":KEY}),
    ] {
        let error = fixture
            .response(put(Reader::Owner, &target, &body), 400)
            .await;
        assert_eq!(error["error"]["reason"], "validation-failed");
        assert!(!error.to_string().contains(KEY));
        assert!(!error.to_string().contains(ENDPOINT));
        assert!(!error.to_string().contains(TOKEN));
    }
    for (body, kind) in [
        (json!({"kind":"api-key","apiKey":"!"}), "api-key"),
        (json!({"kind":"subscription","token":"!"}), "subscription"),
    ] {
        assert_eq!(
            fixture
                .response(put(Reader::Owner, &target, &body), 200)
                .await,
            json!({"agent":"claude","kind":kind,"state":"ready"})
        );
    }
}

#[tokio::test]
async fn endpoint_urls_require_https_and_a_public_dns_host_in_production() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let target = item(&workspace());
    for url in [
        "relative/path",
        "https://127.0.0.1/model",
        "https://[::1]/model",
        "https://localhost./model",
        "https://intranet/model",
        "https://intranet./model",
        "https://invalid_host.example.com/model",
        "https://name@models.example.com/model",
        "https://:password@models.example.com/model",
        "https://models.example.com/model?private",
        "https://models.example.com/model#private",
        "http://127.0.0.1:4000/model",
        "https://api.localhost/model",
        "https://printer.local/model",
        "https://models.test/model",
        "https://models.invalid/model",
        "https://models.onion/model",
        "https://models.alt/model",
        "https://svc.internal/model",
        "https://router.home.arpa/model",
        "https://home.arpa/model",
        "https://models.example/model",
        "https://svc.internal./model",
    ] {
        let body = json!({"kind":"endpoint","url":url,"apiKey":KEY});
        let (status, error) = fixture.exchange(put(Reader::Admin, &target, &body)).await;
        assert_eq!(status, 400, "{url}");
        assert_eq!(error["error"]["reason"], "validation-failed", "{url}");
        assert!(!error.to_string().contains(url), "{url}");
    }
    let body = json!({"kind":"endpoint","url":"https://models.contest/anthropic","apiKey":KEY});
    assert_eq!(
        fixture
            .response(put(Reader::Admin, &target, &body), 200)
            .await,
        json!({"agent":"claude","kind":"endpoint","state":"ready"})
    );
}

#[tokio::test]
async fn development_http_admits_only_numeric_loopback() {
    let Some(fixture) = fixture(true, true) else {
        return;
    };
    let target = item(ACCOUNT);
    for url in ["http://127.0.0.2:4000/model", "http://[::1]:4000/model"] {
        let body = json!({"kind":"endpoint","url":url,"apiKey":KEY});
        assert_eq!(
            fixture
                .response(put(Reader::Owner, &target, &body), 200)
                .await,
            json!({"agent":"claude","kind":"endpoint","state":"ready"})
        );
    }
    for url in [
        "http://localhost:4000/model",
        "http://192.0.2.1:4000/model",
        "http://[2001:db8::1]:4000/model",
        "http://models.example.com/model",
    ] {
        let body = json!({"kind":"endpoint","url":url,"apiKey":KEY});
        let (status, error) = fixture.exchange(put(Reader::Owner, &target, &body)).await;
        assert_eq!(status, 400, "{url}");
        assert_eq!(error["error"]["reason"], "validation-failed", "{url}");
    }
}

#[tokio::test]
async fn login_routes_validate_parameters_json_and_body_size() {
    let Some(fixture) = fixture(true, false) else {
        return;
    };
    let target = item(ACCOUNT);
    let body = json!({"kind":"api-key","apiKey":KEY});
    let requests = [
        put(Reader::Owner, &format!("{ACCOUNT}/codex"), &body),
        remove(Reader::Owner, &format!("{ACCOUNT}/codex")),
        get(
            Some(Reader::Owner),
            "/v1/workspaces/invalid-id/agent-logins",
        ),
        get(Some(Reader::Owner), &format!("{ACCOUNT}?limit=0")),
        request(Method::PUT, Some(Reader::Owner), &target, true)
            .header(header::CONTENT_TYPE, "text/plain")
            .body(Body::from(body.to_string()))
            .unwrap(),
        request(Method::PUT, Some(Reader::Owner), &target, true)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from("{"))
            .unwrap(),
    ];
    for request in requests {
        let error = fixture.response(request, 400).await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
    let request = request(Method::PUT, Some(Reader::Owner), &target, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(" ".repeat(16 * 1024 + 1)))
        .unwrap();
    assert_eq!(
        fixture.response(request, 413).await["error"]["reason"],
        "payload-too-large"
    );
}

#[test]
fn put_schemas_close_each_kind_and_allow_subscriptions_only_for_the_account() {
    let account = validator_at(
        "/paths/~1v1~1account~1agent-logins~1{agent}/put/requestBody/content/application~1json/schema",
    );
    let workspace = validator_at(
        "/paths/~1v1~1workspaces~1{workspaceId}~1agent-logins~1{agent}/put/requestBody/content/application~1json/schema",
    );
    for (input, account_valid, workspace_valid) in [
        (json!({"kind":"api-key","apiKey":KEY}), true, true),
        (
            json!({"kind":"endpoint","url":ENDPOINT,"apiKey":KEY}),
            true,
            true,
        ),
        (json!({"kind":"subscription","token":TOKEN}), true, false),
        (json!({"kind":"api-key","apiKey":"a b"}), false, false),
        (
            json!({"kind":"api-key","apiKey":KEY,"url":ENDPOINT}),
            false,
            false,
        ),
        (
            json!({"kind":"endpoint","url":ENDPOINT,"apiKey":KEY,"extra":true}),
            false,
            false,
        ),
        (json!({"kind":"endpoint","apiKey":KEY}), false, false),
        (json!({"kind":"subscription","apiKey":KEY}), false, false),
        (json!({"kind":"subscription","token":"a b"}), false, false),
        (
            json!({"kind":"subscription","token":TOKEN,"apiKey":KEY}),
            false,
            false,
        ),
        (Value::Null, false, false),
    ] {
        assert_eq!(account.is_valid(&input), account_valid, "account: {input}");
        assert_eq!(
            workspace.is_valid(&input),
            workspace_valid,
            "workspace: {input}"
        );
    }
}
