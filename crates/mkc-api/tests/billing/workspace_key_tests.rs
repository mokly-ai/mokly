//! Workspace changes require a key without a project list.

use mkc_domain::ids::ProjectId;
use reqwest::Method;
use serde_json::json;

use super::harness::Harness;
use super::review_fixes_support::{create_workspace, live_workspace, parse_workspace};

fn create_project(app: &Harness, workspace: &str, slug: &str) -> ProjectId {
    let project = app.json(
        app.request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/projects"),
        )
        .json(&json!({
            "name": slug,
            "slug": slug,
            "repository": format!("github.com/acme/{slug}"),
            "configPath": "mokly.config.json"
        }))
        .send()
        .unwrap(),
        201,
    );
    ProjectId(project["id"].as_str().unwrap().parse().unwrap())
}

fn restricted_key(app: &Harness, project: ProjectId, scope: &str) -> String {
    let key = app.json(
        app.request(Method::POST, "/v1/account/api-keys")
            .json(&json!({
                "name": "Project automation",
                "scopes": [scope],
                "projectIds": [project]
            }))
            .send()
            .unwrap(),
        201,
    );
    key["secret"].as_str().unwrap().to_owned()
}

#[test]
fn project_limited_personal_key_preserves_workspace_projects_and_subscription() {
    let app = Harness::start().expect("workspace key tests require Postgres");
    let name = "Scoped deletion";
    let workspace = live_workspace(&app, name, "evt_scopeddeletion");
    let listed = create_project(&app, &workspace, "listed");
    let unlisted = create_project(&app, &workspace, "unlisted");
    let key = restricted_key(&app, listed, "workspaces:write");
    let path = format!("/v1/workspaces/{workspace}");
    let version = app.json(app.request(Method::GET, &path).send().unwrap(), 200)["version"].clone();

    let response = app
        .anonymous(Method::DELETE, &path)
        .bearer_auth(&key)
        .json(&json!({"version": version, "confirmationName": name}))
        .send()
        .unwrap();
    assert_eq!(
        app.json(response, 403)["error"]["reason"],
        "permission-denied"
    );
    assert_eq!(
        app.json(app.request(Method::GET, &path).send().unwrap(), 200)["name"],
        name
    );
    app.queries(&mut |queries| {
        assert_eq!(queries.project(unlisted).unwrap().unwrap().id, unlisted);
        let subscription = queries
            .billing_subscription(parse_workspace(&workspace))
            .unwrap()
            .unwrap();
        assert_eq!(subscription.provider_subscription_id, "sub_fixture");
        assert!(subscription.status.is_live());
    });
    assert!(
        app.stripe
            .calls()
            .iter()
            .all(|call| call.method != "DELETE")
    );
}

#[test]
fn project_limited_personal_key_cannot_invite_a_workspace_admin() {
    let app = Harness::start().expect("workspace key tests require Postgres");
    let workspace = create_workspace(&app, "Scoped invitation");
    let listed = create_project(&app, &workspace, "listed");
    let key = restricted_key(&app, listed, "members:write");
    let path = format!("/v1/workspaces/{workspace}/members");
    let response = app
        .anonymous(Method::POST, &path)
        .bearer_auth(&key)
        .json(&json!({"email": &app.reviewer.email, "role": "admin"}))
        .send()
        .unwrap();
    assert_eq!(
        app.json(response, 403)["error"]["reason"],
        "permission-denied"
    );
    let members = app.json(app.request(Method::GET, &path).send().unwrap(), 200);
    let members = members["items"].as_array().unwrap();
    assert_eq!(members.len(), 1);
    assert_eq!(members[0]["role"], "owner");
}
