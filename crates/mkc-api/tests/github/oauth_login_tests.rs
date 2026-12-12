//! Scoped management and revocation of a user's OAuth logins.

use chrono::{Duration, Utc};
use mkc_auth::runtime::hash;
use mkc_domain::ids::ProjectId;
use reqwest::Method;
use serde_json::json;

use super::harness::{Harness, json as response_json};
use super::oauth_deadline_tests;
use super::oauth_tests::{
    CLI, DESKTOP, DESKTOP_REDIRECT, LOGINS, LOOPBACK, REVOKE, access, approve, authorization,
    exchange, form, invalid_grant, refresh, refresh_secret, session,
};

#[test]
fn signed_in_apps_pages_use_recent_use_then_approval_order() {
    let (app, clock, start) = oauth_deadline_tests::harness();
    let approve_device = |label| {
        let mut input = authorization(CLI, LOOPBACK, "keys:read");
        input["device_label"] = json!(label);
        approve(&app, &input)
    };
    let first = exchange(&app, CLI, &approve_device("First used"), LOOPBACK);
    clock.at(start + Duration::minutes(1));
    exchange(&app, CLI, &approve_device("Second used"), LOOPBACK);
    clock.at(start + Duration::minutes(2));
    response_json(refresh(&app, CLI, refresh_secret(&first)), 200);
    approve_device("First pending");
    clock.at(start + Duration::minutes(3));
    approve_device("Second pending");

    let page = response_json(
        app.request(Method::GET, &format!("{LOGINS}?limit=1"))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(page["items"][0]["deviceLabel"], "First used");
    let cursor = page["nextCursor"].as_str().unwrap();
    let id = page["items"][0]["id"].as_str().unwrap();
    let revoked = app
        .request(Method::DELETE, &format!("{LOGINS}/{id}"))
        .send()
        .unwrap();
    assert_eq!(revoked.status(), 204);
    let remaining = response_json(
        app.request(Method::GET, &format!("{LOGINS}?cursor={cursor}"))
            .send()
            .unwrap(),
        200,
    );
    let labels: Vec<_> = remaining["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|row| row["deviceLabel"].as_str().unwrap())
        .collect();
    assert_eq!(labels, ["Second used", "Second pending", "First pending"]);
    assert_eq!(remaining["nextCursor"], serde_json::Value::Null);
}

#[test]
fn oauth_signed_in_apps_use_the_calling_login_and_revoke_either_token() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    let mut input = authorization(DESKTOP, DESKTOP_REDIRECT, "keys:read keys:write");
    input.as_object_mut().unwrap().remove("redirect_uri");
    input["device_label"] = json!(format!("Desk\0{}€", "é".repeat(47)));
    let code = approve(&app, &input);
    let desktop = exchange(&app, DESKTOP, &code, DESKTOP_REDIRECT);
    let code = approve(&app, &authorization(CLI, LOOPBACK, "keys:read"));
    let cli = exchange(&app, CLI, &code, LOOPBACK);
    let list = app.request(Method::GET, LOGINS).send().unwrap();
    let browser = response_json(list, 200);
    assert_eq!(browser["items"].as_array().unwrap().len(), 2);
    assert_eq!(browser["items"][0]["current"], false);
    assert_eq!(browser["items"][1]["current"], false);
    let list = app
        .bearer_request(Method::GET, LOGINS)
        .bearer_auth(access(&desktop))
        .send()
        .unwrap();
    let list = response_json(list, 200);
    let current = list["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["current"] == true)
        .unwrap();
    assert_eq!(current["clientId"], DESKTOP);
    assert_eq!(current["deviceLabel"], format!("Desk{}", "é".repeat(47)));
    assert!(current["lastUsedAt"].is_string());
    let path = format!("{LOGINS}/{}", current["id"].as_str().unwrap());
    let denied = app
        .bearer_request(Method::DELETE, &path)
        .bearer_auth(access(&cli))
        .send()
        .unwrap();
    assert_eq!(
        response_json(denied, 403)["error"]["reason"],
        "scope-missing"
    );
    let revoked = app
        .bearer_request(Method::DELETE, &path)
        .bearer_auth(access(&desktop))
        .send()
        .unwrap();
    assert_eq!(revoked.status(), 204);
    assert_eq!(session(&app, access(&desktop)).status(), 401);

    for (token_kind, token) in [
        ("access_token", access(&cli)),
        ("refresh_token", refresh_secret(&cli)),
    ] {
        let revoked = form(
            &app,
            REVOKE,
            &[
                ("client_id", CLI),
                ("token", token),
                ("token_type_hint", token_kind),
            ],
        )
        .send()
        .unwrap();
        assert_eq!(revoked.status(), 200);
        assert_eq!(revoked.bytes(), Vec::<u8>::new());
    }
    invalid_grant(refresh(&app, CLI, refresh_secret(&cli)));
    let code = approve(&app, &authorization(CLI, LOOPBACK, "keys:read"));
    let login = exchange(&app, CLI, &code, LOOPBACK);
    assert_eq!(
        form(
            &app,
            REVOKE,
            &[("client_id", CLI), ("token", refresh_secret(&login))]
        )
        .send()
        .unwrap()
        .status(),
        200
    );
    assert_eq!(session(&app, access(&login)).status(), 401);
    let list = response_json(app.request(Method::GET, LOGINS).send().unwrap(), 200);
    assert_eq!(list, json!({"items": [], "nextCursor": null}));
}

#[test]
fn oauth_catalogue_grants_require_publications_read_and_bind_the_login_user() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    let workspace = app.workspace("Grant workspace");
    let project = app.seeded_project(workspace["id"].as_str().unwrap(), "site", "ACME/Repo");
    let project = ProjectId(project["id"].as_str().unwrap().parse().unwrap());
    let publication = app.publish(
        project,
        "github.com/ACME/Repo",
        "1111111111111111111111111111111111111111",
    );
    let path = format!("/v1/projects/{project}/publications/{publication}/access-grants");
    let issue = |scope| {
        let code = approve(&app, &authorization(CLI, LOOPBACK, scope));
        let login = exchange(&app, CLI, &code, LOOPBACK);
        app.bearer_request(Method::POST, &path)
            .bearer_auth(access(&login))
            .json(&json!({}))
            .send()
            .unwrap()
    };
    assert_eq!(
        response_json(issue("publish"), 403)["error"]["reason"],
        "scope-missing"
    );
    let grant = response_json(issue("publications:read"), 201);
    assert!(grant["exchangeUrl"].as_str().unwrap().ends_with("/_access"));
    let digest = hash(grant["grant"].as_str().unwrap());
    app.queries(&mut |queries| {
        let grant = queries
            .consume_catalogue_grant(&digest, publication, Utc::now())?
            .unwrap();
        assert_eq!(grant.user_id, app.user);
        Ok(())
    });
}
