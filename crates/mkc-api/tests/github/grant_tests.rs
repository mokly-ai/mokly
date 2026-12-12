//! GitHub sign-in keeps the member's grant; a new sign-in replaces it, a
//! disconnection removes it, and the installation flow keeps none.

use reqwest::Method;
use serde_json::{Value, json};
use uuid::Uuid;

use super::harness::{Harness, json as response_json};

/// The member's usable grant: its ID, its GitHub account and its sealed bytes.
fn grant(app: &Harness) -> Option<(Uuid, i64, Vec<u8>)> {
    let mut grant = None;
    app.queries(&mut |queries| {
        grant = match queries.usable_github_token(app.user)? {
            Some(id) => queries
                .github_token(id)?
                .map(|stored| (stored.id, stored.github_user_id, stored.secret)),
            None => None,
        };
        Ok(())
    });
    grant
}

fn token_usable(app: &Harness) -> Value {
    let session = response_json(app.request(Method::GET, "/v1/session").send().unwrap(), 200);
    session["user"]["githubTokenUsable"].clone()
}

/// Sign in again from a browser that holds the member's session.
fn sign_in_again(app: &mut Harness) {
    let start = response_json(
        app.request(Method::POST, "/v1/auth/github")
            .json(&json!({"returnTo": "/"}))
            .send()
            .unwrap(),
        200,
    );
    let callback = json!({"code": "second-sign-in", "state": start["state"], "codeVerifier": start["codeVerifier"]});
    let response = app
        .request(Method::POST, "/v1/auth/github/callback")
        .json(&callback)
        .send()
        .unwrap();
    app.session(response);
}

/// Connect the member's GitHub account again from the signed-in session.
fn connect(app: &mut Harness) {
    let start = response_json(
        app.request(Method::POST, "/v1/github/connection")
            .json(&json!({"returnTo": "/dashboard?settings=account"}))
            .send()
            .unwrap(),
        200,
    );
    let callback =
        json!({"code": "connect", "state": start["state"], "codeVerifier": start["codeVerifier"]});
    let response = app
        .request(Method::POST, "/v1/auth/github/callback")
        .json(&callback)
        .send()
        .unwrap();
    app.session(response);
}

#[test]
fn a_sign_in_keeps_a_sealed_grant_that_a_new_sign_in_replaces_and_a_disconnection_removes() {
    let Some(mut app) = Harness::start_with_secret_keys() else {
        return;
    };
    app.sign_in();
    let (signed_in, github_user, secret) = grant(&app).unwrap();
    assert_eq!(github_user, 1);
    let sealed = String::from_utf8_lossy(&secret);
    assert!(
        !sealed.contains("ghu_") && !sealed.contains("ghr_"),
        "the row holds no token text"
    );
    assert_eq!(token_usable(&app), true);

    sign_in_again(&mut app);
    let (replaced, ..) = grant(&app).unwrap();
    assert_ne!(replaced, signed_in, "a new sign-in keeps a new grant");
    let mut older = Some(None);
    app.queries(&mut |queries| {
        older = Some(queries.github_token(signed_in)?.map(|stored| stored.id));
        Ok(())
    });
    assert_eq!(older, Some(None), "the older grant is gone");

    let removed = app
        .request(Method::DELETE, "/v1/github/connection")
        .send()
        .unwrap();
    assert_eq!(removed.status(), 204);
    assert_eq!(grant(&app), None, "a disconnection removes the grant");
    assert_eq!(token_usable(&app), false);

    connect(&mut app);
    let (connected, ..) = grant(&app).unwrap();
    app.install_project();
    assert_eq!(
        grant(&app).map(|(id, ..)| id),
        Some(connected),
        "the installation flow keeps no grant"
    );
}

#[test]
fn without_secret_keys_a_sign_in_succeeds_and_keeps_no_grant() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    assert_eq!(grant(&app), None);
    assert_eq!(token_usable(&app), false);
}
