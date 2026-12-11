//! OAuth bearer authorization through the real three-request upload exchange.

use std::sync::Arc;
use std::sync::atomic::Ordering;

use mkc_domain::ids::ProjectId;
use mkc_domain::values::Role;
use reqwest::Method;
use serde_json::Value;

use super::check_support::CheckRuntime;
use super::harness::{Harness, json as response_json};
use super::oauth_tests::{CLI, LOGINS, LOOPBACK, access, approve, authorization, exchange};

fn project(app: &Harness) -> ProjectId {
    let workspace = app.workspace("Upload project workspace");
    let project = app.seeded_project(workspace["id"].as_str().unwrap(), "site", "ACME/Repo");
    ProjectId(project["id"].as_str().unwrap().parse().unwrap())
}

fn login(app: &Harness, scope: &str) -> Value {
    let code = approve(app, &authorization(CLI, LOOPBACK, scope));
    exchange(app, CLI, &code, LOOPBACK)
}

fn last_used_at(app: &Harness) -> Value {
    let response = app.request(Method::GET, LOGINS).send().unwrap();
    let logins = response_json(response, 200);
    let last_used_at = logins["items"][0]["lastUsedAt"].clone();
    assert!(last_used_at.is_string());
    last_used_at
}

#[test]
fn oauth_upload_as_a_member_publishes_without_recording_login_use() {
    let runtime = Arc::new(CheckRuntime::default());
    let mut app =
        Harness::start_with_runtime(runtime.clone()).expect("OAuth tests require Postgres");
    app.sign_in();
    let project = project(&app);
    app.queries(&mut |queries| {
        let workspace = queries.project(project)?.unwrap().organization_id;
        let mut membership = queries.members(workspace)?.remove(0);
        membership.role = Role::Reviewer;
        queries.save_member(&membership)?;
        let mut grant = queries.grants(project)?.remove(0);
        grant.role = Role::Member;
        queries.save_grant(&grant)
    });
    let tokens = login(&app, "publish");
    let exchanged_at = last_used_at(&app);
    runtime.offset.store(120, Ordering::SeqCst);
    let publication =
        app.publish_with_bearer(project, "ACME/Repo", &"7".repeat(40), access(&tokens));
    let activity = last_used_at(&app);
    assert_eq!(activity, exchanged_at);
    let path = format!("/v1/projects/{project}/publications/{publication}");
    let publication = response_json(app.request(Method::GET, &path).send().unwrap(), 200);
    assert_eq!(publication["state"], "ready");
}

#[test]
fn oauth_upload_plan_refuses_a_reviewer_before_reading_the_body() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    let project = project(&app);
    app.queries(&mut |queries| {
        let workspace = queries.project(project)?.unwrap().organization_id;
        let mut membership = queries.members(workspace)?.remove(0);
        membership.role = Role::Reviewer;
        queries.save_member(&membership)?;
        let mut grant = queries.grants(project)?.remove(0);
        grant.role = Role::Reviewer;
        queries.save_grant(&grant)
    });
    let tokens = login(&app, "publish");
    let path = format!("/v1/projects/{project}/publications");
    let refused = app
        .bearer_request(Method::POST, &path)
        .bearer_auth(access(&tokens))
        .send()
        .unwrap();
    assert_eq!(
        response_json(refused, 403)["error"]["reason"],
        "upload-forbidden"
    );
}

#[test]
fn oauth_upload_plan_refuses_a_token_without_publish_before_reading_the_body() {
    let mut app = Harness::start().expect("OAuth tests require Postgres");
    app.sign_in();
    let project = project(&app);
    let tokens = login(&app, "publications:read");
    let path = format!("/v1/projects/{project}/publications");
    let refused = app
        .bearer_request(Method::POST, &path)
        .bearer_auth(access(&tokens))
        .send()
        .unwrap();
    assert_eq!(
        response_json(refused, 403)["error"]["reason"],
        "scope-missing"
    );
}
