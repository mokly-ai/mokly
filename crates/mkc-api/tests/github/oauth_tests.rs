//! OAuth requests through the live API and scratch Postgres database.

use std::sync::Barrier;
use std::thread;

use reqwest::Method;
use serde_json::{Value, json};
use url::form_urlencoded;

use crate::contract_client::{ContractRequest, ContractResponse};

use super::harness::{APP, Harness, json as response_json};

pub(super) const AUTHORIZE: &str = "/v1/oauth/authorizations";
pub(super) const TOKEN: &str = "/v1/oauth/token";
pub(super) const REVOKE: &str = "/v1/oauth/revoke";
pub(super) const LOGINS: &str = "/v1/account/logins";
pub(super) const CLI: &str = "mokly-cli";
pub(super) const DESKTOP: &str = "mokly-desktop";
pub(super) const DESKTOP_REDIRECT: &str = "mokly://auth/desktop/callback";
pub(super) const LOOPBACK: &str = "http://127.0.0.1:43792/callback";
pub(super) const VERIFIER: &str = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CHALLENGE: &str = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

pub(super) fn authorization(client: &str, redirect: &str, scope: &str) -> Value {
    json!({
        "client_id": client,
        "response_type": "code",
        "redirect_uri": redirect,
        "scope": scope,
        "code_challenge": CHALLENGE,
        "code_challenge_method": "S256"
    })
}

pub(super) fn approve(app: &Harness, input: &Value) -> String {
    response_json(
        app.request(Method::POST, AUTHORIZE)
            .json(input)
            .send()
            .unwrap(),
        201,
    )["code"]
        .as_str()
        .unwrap()
        .to_owned()
}

pub(super) fn form(app: &Harness, path: &str, values: &[(&str, &str)]) -> ContractRequest {
    let body = form_urlencoded::Serializer::new(String::new())
        .extend_pairs(values)
        .finish();
    app.bearer_request(Method::POST, path)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body(body)
}

fn code_grant(
    app: &Harness,
    client: &str,
    code: &str,
    redirect: &str,
    verifier: &str,
) -> ContractRequest {
    form(
        app,
        TOKEN,
        &[
            ("grant_type", "authorization_code"),
            ("client_id", client),
            ("code", code),
            ("redirect_uri", redirect),
            ("code_verifier", verifier),
        ],
    )
}

pub(super) fn exchange(app: &Harness, client: &str, code: &str, redirect: &str) -> Value {
    response_json(
        code_grant(app, client, code, redirect, VERIFIER)
            .send()
            .unwrap(),
        200,
    )
}

pub(super) fn refresh(app: &Harness, client: &str, refresh: &str) -> ContractResponse {
    form(
        app,
        TOKEN,
        &[
            ("grant_type", "refresh_token"),
            ("client_id", client),
            ("refresh_token", refresh),
        ],
    )
    .send()
    .unwrap()
}

pub(super) fn session(app: &Harness, access: &str) -> ContractResponse {
    app.bearer_request(Method::GET, "/v1/session")
        .bearer_auth(access)
        .send()
        .unwrap()
}

pub(super) fn access(tokens: &Value) -> &str {
    tokens["access_token"].as_str().unwrap()
}

pub(super) fn refresh_secret(tokens: &Value) -> &str {
    tokens["refresh_token"].as_str().unwrap()
}

pub(super) fn invalid_grant(response: ContractResponse) {
    assert_eq!(
        response_json(response, 400),
        json!({"error": "invalid_grant"})
    );
}

#[test]
fn oauth_code_exchange_binds_the_verifier_redirect_and_client_and_has_one_winner() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    for input in [
        authorization(CLI, LOOPBACK, "keys:write"),
        authorization(CLI, "http://127.0.0.1:43792/callback?extra=1", "publish"),
        authorization(CLI, LOOPBACK, ""),
    ] {
        let denied = response_json(
            app.request(Method::POST, AUTHORIZE)
                .json(&input)
                .send()
                .unwrap(),
            400,
        );
        assert_eq!(denied["error"]["reason"], "validation-failed");
    }
    let code = approve(&app, &authorization(CLI, LOOPBACK, "publish"));
    assert_eq!(code.len(), 64);
    for (client, redirect, verifier) in [
        (
            CLI,
            LOOPBACK,
            "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        ),
        (CLI, "http://127.0.0.1:43793/callback", VERIFIER),
        (DESKTOP, LOOPBACK, VERIFIER),
    ] {
        invalid_grant(
            code_grant(&app, client, &code, redirect, verifier)
                .send()
                .unwrap(),
        );
    }
    let start = Barrier::new(2);
    let requests = [
        code_grant(&app, CLI, &code, LOOPBACK, VERIFIER),
        code_grant(&app, CLI, &code, LOOPBACK, VERIFIER),
    ];
    let mut results = thread::scope(|scope| {
        let mut workers = Vec::new();
        for request in requests {
            let start = &start;
            workers.push(scope.spawn(move || {
                start.wait();
                request.send().unwrap()
            }));
        }
        workers
            .into_iter()
            .map(|worker| worker.join().unwrap())
            .collect::<Vec<_>>()
    });
    results.sort_by_key(ContractResponse::status);
    let [winner, loser] = <[_; 2]>::try_from(results).ok().unwrap();
    invalid_grant(loser);
    let tokens = response_json(winner, 200);
    assert_eq!(tokens["scope"], "publish");
    assert_eq!(tokens["expires_in"], 3600);
    assert_eq!(tokens["token_type"], "Bearer");
    assert_eq!(tokens["account"], "octocat@example.com");
    assert!(access(&tokens).starts_with("mka_"));
    assert!(refresh_secret(&tokens).starts_with("mkr_"));

    let response = session(&app, access(&tokens));
    assert_eq!(response.headers()["cache-control"], "no-store");
    assert!(!response.headers().contains_key("set-cookie"));
    let body = response_json(response, 200);
    assert_eq!(body["user"]["id"], app.user.to_string());
    assert_eq!(body["workspaceIds"], json!([]));
    assert!(!body.as_object().unwrap().contains_key("csrfToken"));
    for method in [Method::POST, Method::DELETE] {
        let denied = app
            .bearer_request(method, "/v1/session")
            .bearer_auth(access(&tokens))
            .send()
            .unwrap();
        assert_eq!(
            response_json(denied, 400)["error"]["reason"],
            "validation-failed"
        );
    }
    let denied = app
        .bearer_request(Method::GET, LOGINS)
        .bearer_auth(access(&tokens))
        .send()
        .unwrap();
    assert_eq!(
        response_json(denied, 403)["error"]["reason"],
        "scope-missing"
    );
}

#[test]
fn oauth_refresh_rotates_and_reuse_revokes_all_tokens_of_the_login() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    let redirect = format!("{APP}/oauth/code");
    let code = approve(&app, &authorization(CLI, &redirect, "keys:read"));
    let original = exchange(&app, CLI, &code, &redirect);
    let next = response_json(refresh(&app, CLI, refresh_secret(&original)), 200);
    assert_ne!(refresh_secret(&original), refresh_secret(&next));
    assert_eq!(next["scope"], "keys:read");
    assert_eq!(next["login_expires_at"], original["login_expires_at"]);
    assert_eq!(session(&app, access(&next)).status(), 200);
    invalid_grant(refresh(&app, CLI, refresh_secret(&original)));
    for token in [access(&original), access(&next)] {
        let refused = session(&app, token);
        assert!(!refused.headers().contains_key("www-authenticate"));
        assert_eq!(
            response_json(refused, 401)["error"]["reason"],
            "unauthenticated"
        );
    }
    invalid_grant(refresh(&app, CLI, refresh_secret(&next)));
}
