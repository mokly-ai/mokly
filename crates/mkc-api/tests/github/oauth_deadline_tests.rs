//! Real HTTP and Postgres checks with an injected OAuth clock.

use std::sync::{Arc, Mutex};
use std::time;

use chrono::{DateTime, Duration, Utc};
use mkc_auth::runtime::{Runtime, SystemRuntime};
use mkc_store_interface::auth_prune::PruneBatch;
use mkc_store_interface::error::Result;
use reqwest::Method;
use serde_json::json;
use uuid::Uuid;

use super::harness::{APP, Harness, json as response_json};
use super::oauth_tests::{
    AUTHORIZE, CLI, LOGINS, LOOPBACK, REVOKE, TOKEN, VERIFIER, access, approve, authorization,
    exchange, form, invalid_grant, refresh, refresh_secret, session,
};

pub(super) struct Clock(Mutex<DateTime<Utc>>);

impl Clock {
    pub(super) fn at(&self, now: DateTime<Utc>) {
        *self.0.lock().unwrap() = now;
    }
}

impl Runtime for Clock {
    fn now(&self) -> DateTime<Utc> {
        *self.0.lock().unwrap()
    }

    fn monotonic(&self) -> time::Duration {
        SystemRuntime.monotonic()
    }

    fn id(&self) -> Uuid {
        SystemRuntime.id()
    }

    fn secret(&self) -> Result<String> {
        SystemRuntime.secret()
    }
}

pub(super) fn harness() -> (Harness, Arc<Clock>, DateTime<Utc>) {
    let start = "2028-02-29T12:00:00Z".parse().unwrap();
    let clock = Arc::new(Clock(Mutex::new(start)));
    let mut app = Harness::start_with_runtime(clock.clone()).expect("OAuth tests require Postgres");
    app.sign_in();
    (app, clock, start)
}

#[test]
fn oauth_access_refresh_and_login_expire_at_their_exact_deadlines() {
    let (app, clock, start) = harness();
    let expires: DateTime<Utc> = "2029-02-28T12:00:00Z".parse().unwrap();
    let input = authorization(CLI, LOOPBACK, "publish");
    let expires_unused = approve(&app, &input);
    let code = approve(&app, &input);
    let mut rolling = exchange(&app, CLI, &code, LOOPBACK);
    assert_eq!(rolling["login_expires_at"], "2029-02-28T12:00:00Z");
    let code = approve(&app, &input);
    let idle = exchange(&app, CLI, &code, LOOPBACK);

    clock.at(start + Duration::minutes(5));
    assert_eq!(session(&app, access(&rolling)).status(), 200);
    let expired_code = form(
        &app,
        TOKEN,
        &[
            ("client_id", CLI),
            ("grant_type", "authorization_code"),
            ("code", &expires_unused),
            ("redirect_uri", LOOPBACK),
            ("code_verifier", VERIFIER),
        ],
    )
    .send()
    .unwrap();
    invalid_grant(expired_code);
    clock.at(start + Duration::hours(1));
    assert_eq!(session(&app, access(&rolling)).status(), 401);

    let mut at = start + Duration::days(29);
    clock.at(at);
    rolling = response_json(refresh(&app, CLI, refresh_secret(&rolling)), 200);
    clock.at(start + Duration::days(30));
    invalid_grant(refresh(&app, CLI, refresh_secret(&idle)));

    while at + Duration::days(29) < expires {
        at += Duration::days(29);
        clock.at(at);
        rolling = response_json(refresh(&app, CLI, refresh_secret(&rolling)), 200);
    }
    clock.at(expires - Duration::seconds(1));
    let last = response_json(refresh(&app, CLI, refresh_secret(&rolling)), 200);
    assert_eq!(session(&app, access(&last)).status(), 200);
    clock.at(expires);
    invalid_grant(refresh(&app, CLI, refresh_secret(&last)));
    assert_eq!(session(&app, access(&last)).status(), 401);
}

#[test]
fn expired_access_token_does_not_revoke_a_current_oauth_login() {
    let (app, clock, start) = harness();
    let code = approve(&app, &authorization(CLI, LOOPBACK, "publish"));
    let initial = exchange(&app, CLI, &code, LOOPBACK);
    clock.at(start + Duration::minutes(30));
    let current = response_json(refresh(&app, CLI, refresh_secret(&initial)), 200);
    clock.at(start + Duration::hours(1));
    let revoked = form(
        &app,
        REVOKE,
        &[("client_id", CLI), ("token", access(&initial))],
    )
    .send()
    .unwrap();
    assert_eq!(revoked.status(), 200);
    assert_eq!(revoked.bytes(), Vec::<u8>::new());
    assert_eq!(session(&app, access(&current)).status(), 200);
}

#[test]
fn unused_oauth_approval_leaves_signed_in_apps_when_its_code_ends() {
    let (app, clock, start) = harness();
    approve(&app, &authorization(CLI, LOOPBACK, "publish"));
    let list = || response_json(app.request(Method::GET, LOGINS).send().unwrap(), 200);
    let code_end = start + Duration::minutes(5);
    clock.at(code_end - Duration::seconds(1));
    let before = list();
    assert_eq!(before["items"].as_array().unwrap().len(), 1);
    assert_eq!(before["items"][0]["clientId"], CLI);
    assert_eq!(before["items"][0]["lastUsedAt"], serde_json::Value::Null);
    clock.at(code_end);
    assert_eq!(list(), json!({"items": [], "nextCursor": null}));
    app.queries(&mut |queries| {
        let batch = PruneBatch {
            limit: 10,
            timeout: time::Duration::from_secs(5),
        };
        assert_eq!(
            queries.prune_oauth_logins(code_end - Duration::seconds(1), batch)?,
            0
        );
        assert_eq!(queries.prune_oauth_logins(code_end, batch)?, 1);
        Ok(())
    });
}

#[test]
fn oauth_routes_apply_independent_peer_windows_after_body_checks() {
    let (app, clock, start) = harness();
    let discovery = response_json(
        app.bearer_request(Method::GET, "/.well-known/oauth-authorization-server")
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(discovery["issuer"], app.origin);
    assert_eq!(
        discovery["authorization_endpoint"],
        format!("{APP}/oauth/authorize")
    );
    assert_eq!(
        discovery["token_endpoint"],
        format!("{}/v1/oauth/token", app.origin)
    );
    assert_eq!(
        discovery["revocation_endpoint"],
        format!("{}/v1/oauth/revoke", app.origin)
    );
    assert_eq!(
        discovery["grant_types_supported"],
        json!(["authorization_code", "refresh_token"])
    );
    assert_eq!(discovery["response_types_supported"], json!(["code"]));
    assert_eq!(
        discovery["code_challenge_methods_supported"],
        json!(["S256"])
    );
    assert_eq!(
        discovery["token_endpoint_auth_methods_supported"],
        json!(["none"])
    );

    let malformed = app
        .bearer_request(Method::POST, TOKEN)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body("client_id=mokly-cli&client_id=mokly-cli&grant_type=refresh_token")
        .send()
        .unwrap();
    assert_eq!(
        response_json(malformed, 400),
        json!({"error": "invalid_request"})
    );
    let refused = app
        .bearer_request(Method::POST, AUTHORIZE)
        .json(&json!({}))
        .send()
        .unwrap();
    assert_eq!(
        response_json(refused, 401)["error"]["reason"],
        "unauthenticated"
    );
    let unknown_client = form(
        &app,
        TOKEN,
        &[("client_id", "third-party"), ("grant_type", "other")],
    )
    .send()
    .unwrap();
    assert_eq!(
        response_json(unknown_client, 400),
        json!({"error": "invalid_client"})
    );
    let wrong_grant = form(&app, TOKEN, &[("client_id", CLI), ("grant_type", "other")])
        .send()
        .unwrap();
    assert_eq!(
        response_json(wrong_grant, 400),
        json!({"error": "unsupported_grant_type"})
    );
    for _ in 0..18 {
        invalid_grant(refresh(&app, CLI, "unknown"));
    }
    let limited = refresh(&app, CLI, "unknown");
    assert_eq!(limited.headers()["retry-after"], "60");
    assert_eq!(
        response_json(limited, 429),
        json!({"error": "temporarily_unavailable"})
    );

    let revoke = || {
        form(&app, REVOKE, &[("client_id", CLI), ("token", "unknown")])
            .send()
            .unwrap()
    };
    for _ in 0..20 {
        assert_eq!(revoke().status(), 200);
    }
    let limited = revoke();
    assert_eq!(limited.headers()["retry-after"], "60");
    assert_eq!(
        response_json(limited, 429),
        json!({"error": "temporarily_unavailable"})
    );

    let invalid = authorization(CLI, LOOPBACK, "keys:write");
    let approve = || {
        app.request(Method::POST, AUTHORIZE)
            .json(&invalid)
            .send()
            .unwrap()
    };
    for _ in 0..20 {
        assert_eq!(
            response_json(approve(), 400)["error"]["reason"],
            "validation-failed"
        );
    }
    let limited = approve();
    assert_eq!(limited.headers()["retry-after"], "60");
    assert_eq!(
        response_json(limited, 429)["error"]["reason"],
        "rate-limited"
    );
    clock.at(start + Duration::seconds(60));
    invalid_grant(refresh(&app, CLI, "unknown"));
    assert_eq!(revoke().status(), 200);
    assert_eq!(approve().status(), 400);
}
