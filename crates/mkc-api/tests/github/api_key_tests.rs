//! Key management and scoped publishing through the real HTTP API.

use std::sync::Arc;
use std::sync::atomic::Ordering;

use chrono::{DateTime, Duration, Utc};
use mkc_domain::ids::{ProjectId, TokenId};
use mkc_domain::values::Role;
use reqwest::Method;
use serde_json::{Value, json};

use super::check_support::CheckRuntime;
use super::harness::{Harness, json as response_json};

const PERSONAL: &str = "/v1/account/api-keys";
const LOOKUP: &str =
    "/v1/publish-targets?repository=github.com%2FACME%2FRepo&configPath=mokly.config.json";

fn project_id(value: &Value) -> ProjectId {
    ProjectId(value["id"].as_str().unwrap().parse().unwrap())
}

fn secret(value: &Value) -> &str {
    value["secret"].as_str().unwrap()
}

#[test]
fn personal_keys_keep_scopes_expiry_and_secret_bound_to_the_account() {
    let runtime = Arc::new(CheckRuntime::default());
    let Some(mut app) = Harness::start_with_runtime(runtime.clone()) else {
        return;
    };
    app.sign_in();
    let denied = response_json(
        app.request(Method::POST, PERSONAL)
            .json(&json!({"name":"Bad","scopes":["keys:write"]}))
            .send()
            .unwrap(),
        400,
    );
    assert_eq!(denied["error"]["reason"], "validation-failed");
    let created = response_json(
        app.request(Method::POST, PERSONAL)
            .json(&json!({"name":"Laptop","scopes":["keys:read","account:write"]}))
            .send()
            .unwrap(),
        201,
    );
    let key = &created["key"];
    assert_eq!(
        key["owner"],
        json!({"kind":"personal","userId":app.user.to_string()})
    );
    assert_eq!(key["prefix"], &secret(&created)[..12]);
    assert_eq!(secret(&created).len(), 68);
    let timestamp = |field: &str| {
        key[field]
            .as_str()
            .unwrap()
            .parse::<DateTime<Utc>>()
            .unwrap()
    };
    assert_eq!(
        timestamp("expiresAt") - timestamp("createdAt"),
        Duration::days(90)
    );
    assert_eq!(key["lastUsedAt"], Value::Null);

    let listed = response_json(
        app.bearer_request(Method::GET, PERSONAL)
            .bearer_auth(secret(&created))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(listed["items"][0]["id"], key["id"]);
    assert!(listed["items"][0].get("secret").is_none());
    assert!(listed["items"][0].get("tokenHash").is_none());
    let first_use = listed["items"][0]["lastUsedAt"].clone();
    assert!(first_use.is_string());
    runtime.offset.store(240, Ordering::SeqCst);
    let repeated = response_json(
        app.bearer_request(Method::GET, PERSONAL)
            .bearer_auth(secret(&created))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(repeated["items"][0]["lastUsedAt"], first_use);

    let updated = response_json(
        app.bearer_request(Method::PATCH, "/v1/account")
            .bearer_auth(secret(&created))
            .json(&json!({"name":"Updated"}))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(updated["name"], "Updated");
    let session = response_json(
        app.bearer_request(Method::GET, "/v1/session")
            .bearer_auth(secret(&created))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(session["user"]["id"], app.user.to_string());
    assert!(session.get("csrfToken").is_none());
    let both = response_json(
        app.request(Method::GET, PERSONAL)
            .bearer_auth(secret(&created))
            .send()
            .unwrap(),
        400,
    );
    assert_eq!(both["error"]["reason"], "validation-failed");
    let cannot_create = response_json(
        app.bearer_request(Method::POST, PERSONAL)
            .bearer_auth(secret(&created))
            .json(&json!({"name":"Other","scopes":["keys:read"]}))
            .send()
            .unwrap(),
        403,
    );
    assert_eq!(cannot_create["error"]["reason"], "scope-missing");
    runtime
        .offset
        .store(Duration::days(91).num_seconds(), Ordering::SeqCst);
    let ended = response_json(
        app.bearer_request(Method::GET, PERSONAL)
            .bearer_auth(secret(&created))
            .send()
            .unwrap(),
        401,
    );
    assert_eq!(ended["error"]["reason"], "unauthenticated");
}

#[test]
fn github_connection_refuses_a_valid_key_because_it_requires_a_session() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    let key = response_json(
        app.request(Method::POST, PERSONAL)
            .json(&json!({"name":"Automation","scopes":["github:write"]}))
            .send()
            .unwrap(),
        201,
    );
    let connect = || {
        app.bearer_request(Method::POST, "/v1/github/connection")
            .bearer_auth(secret(&key))
            .json(&json!({}))
            .send()
            .unwrap()
    };
    let denied = response_json(connect(), 403);
    assert_eq!(denied["error"]["reason"], "permission-denied");
    let id = key["key"]["id"].as_str().unwrap();
    let revoked = app
        .request(Method::DELETE, &format!("{PERSONAL}/{id}"))
        .send()
        .unwrap();
    assert_eq!(revoked.status(), 204);
    let unauthenticated = response_json(connect(), 401);
    assert_eq!(unauthenticated["error"]["reason"], "unauthenticated");
}

#[test]
fn lookup_and_upload_follow_each_keys_project_and_current_role() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    let workspace = app.workspace("Key workspace");
    let workspace_id = workspace["id"].as_str().unwrap();
    let project = project_id(&app.seeded_project(workspace_id, "site", "ACME/Repo"));
    let other_workspace = app.workspace("Other workspace");
    let other = project_id(&app.unlinked_project(
        other_workspace["id"].as_str().unwrap(),
        "other",
        "acme/repo",
    ));
    let keys_path = format!("/v1/projects/{project}/api-keys");
    let rejected = response_json(
        app.request(Method::POST, &keys_path)
            .json(&json!({"name":"Bad","scopes":["account:read"]}))
            .send()
            .unwrap(),
        400,
    );
    assert_eq!(rejected["error"]["reason"], "validation-failed");
    let project_key = response_json(
        app.request(Method::POST, &keys_path)
            .json(&json!({"name":"CI","scopes":["projects:read","publish"],"expiresIn":"never"}))
            .send()
            .unwrap(),
        201,
    );
    assert_eq!(project_key["key"]["expiresAt"], Value::Null);
    let personal_key = response_json(app.request(Method::POST, PERSONAL)
        .json(&json!({"name":"Laptop","scopes":["publish"],"projectIds":[project.to_string()],"expiresIn":"30-days"}))
        .send().unwrap(), 201);
    let read_key = response_json(
        app.request(Method::POST, &keys_path)
            .json(&json!({"name":"Reader","scopes":["projects:read"]}))
            .send()
            .unwrap(),
        201,
    );

    let expected = json!({"targets":[{
        "workspaceSlug": "key-workspace",
        "projectSlug":"site",
        "planUrl": format!("{}/v1/projects/{project}/publications", app.origin),
    }]});
    for key in [&project_key, &personal_key] {
        let target = response_json(
            app.bearer_request(Method::GET, LOOKUP)
                .bearer_auth(secret(key))
                .send()
                .unwrap(),
            200,
        );
        assert_eq!(target, expected);
        let refused = response_json(
            app.bearer_request(Method::POST, &format!("/v1/projects/{other}/publications"))
                .bearer_auth(secret(key))
                .send()
                .unwrap(),
            403,
        );
        assert_eq!(refused["error"]["reason"], "upload-forbidden");
    }
    let denied = response_json(
        app.bearer_request(Method::GET, &format!("/v1/projects/{other}"))
            .bearer_auth(secret(&project_key))
            .send()
            .unwrap(),
        404,
    );
    assert_eq!(denied["error"]["reason"], "not-found");
    let denied = response_json(
        app.bearer_request(
            Method::POST,
            &format!("/v1/projects/{project}/publications"),
        )
        .bearer_auth(secret(&read_key))
        .send()
        .unwrap(),
        403,
    );
    assert_eq!(denied["error"]["reason"], "scope-missing");

    app.queries(&mut |queries| {
        let workspace = queries.project(project)?.unwrap().organization_id;
        let mut membership = queries.members(workspace)?.remove(0);
        membership.role = Role::Reviewer;
        queries.save_member(&membership)?;
        let mut grant = queries.grants(project)?.remove(0);
        grant.role = Role::Member;
        queries.save_grant(&grant)
    });
    app.publish_with_bearer(project, "ACME/Repo", &"5".repeat(40), secret(&personal_key));
    app.queries(&mut |queries| {
        let id = TokenId(personal_key["key"]["id"].as_str().unwrap().parse().unwrap());
        assert!(queries.api_key(id)?.unwrap().last_used_at.is_some());
        let mut grant = queries.grants(project)?.remove(0);
        grant.role = Role::Reviewer;
        queries.save_grant(&grant)
    });
    let denied = response_json(
        app.bearer_request(
            Method::POST,
            &format!("/v1/projects/{project}/publications"),
        )
        .bearer_auth(secret(&personal_key))
        .send()
        .unwrap(),
        403,
    );
    assert_eq!(denied["error"]["reason"], "upload-forbidden");
    let targets = response_json(
        app.bearer_request(Method::GET, LOOKUP)
            .bearer_auth(secret(&personal_key))
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(targets, json!({"targets":[]}));
    app.publish_with_bearer(project, "ACME/Repo", &"6".repeat(40), secret(&project_key));
    let denied = response_json(app.request(Method::GET, &keys_path).send().unwrap(), 403);
    assert_eq!(denied["error"]["reason"], "permission-denied");
}
