//! Bearer scopes control build data in direct reads and publication lists.

use chrono::{Duration, Utc};
use mkc_domain::ids::BuildId;
use mkc_store_interface::github_state::DeliveryStatus;
use reqwest::Method;
use serde_json::{Value, json};

use super::super::harness::{self, Harness};
use super::super::workflow::Project;
use super::support::{publication, refusal, schedule};

fn scenario() -> (Harness, Project, BuildId, String) {
    let mut app = Harness::start().expect("build scope tests require Postgres");
    app.sign_in();
    let project = app.install_project();
    app.send("pull_request", "pull_request", DeliveryStatus::Done);
    let at = Utc::now();
    let build = schedule(&app, &project, "topic", 2, Some(42), at);
    let published = publication(project.id, "topic", 1, at - Duration::seconds(1));
    app.queries(&mut |queries| queries.insert_publication(&published));
    (app, project, build, published.id.to_string())
}

fn read(app: &Harness, root: &str, route: &str, secret: &str) -> Value {
    harness::json(
        app.bearer_request(Method::GET, &format!("{root}/{route}"))
            .bearer_auth(secret)
            .send()
            .unwrap(),
        200,
    )
}

fn reference_build(
    app: &Harness,
    root: &str,
    route: &str,
    selector: (&str, Value),
    secret: &str,
) -> Value {
    let page = read(app, root, route, secret);
    let (field, value) = selector;
    page["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row[field] == value)
        .unwrap()["newestBuild"]
        .clone()
}

#[test]
fn publications_only_key_omits_builds_before_paging_and_hides_summaries() {
    let (app, project, build, publication) = scenario();
    let root = format!("/v1/projects/{}", project.id);
    let key = harness::json(
        app.request(Method::POST, "/v1/account/api-keys")
            .json(&json!({"name":"History reader","scopes":["publications:read"]}))
            .send()
            .unwrap(),
        201,
    );
    let secret = key["secret"].as_str().unwrap();
    refusal(
        app.bearer_request(Method::GET, &format!("{root}/builds/{build}"))
            .bearer_auth(secret)
            .send()
            .unwrap(),
        403,
        "scope-missing",
    );
    let history = read(&app, &root, "history?branch=topic&limit=1", secret);
    assert_eq!(history["items"][0]["kind"], "publication");
    assert_eq!(history["items"][0]["publication"]["id"], publication);
    assert_eq!(history["nextCursor"], Value::Null);
    assert_eq!(
        reference_build(&app, &root, "branches", ("name", json!("topic")), secret),
        Value::Null
    );
    assert_eq!(
        reference_build(&app, &root, "pull-requests", ("number", json!(42)), secret),
        Value::Null
    );
}

#[test]
fn project_key_with_build_read_sees_its_builds_and_reference_summaries() {
    let (app, project, build, _) = scenario();
    let root = format!("/v1/projects/{}", project.id);
    let key = harness::json(
        app.request(Method::POST, &format!("{root}/api-keys"))
            .json(&json!({
                "name":"Build reader",
                "scopes":["publications:read","builds:read"]
            }))
            .send()
            .unwrap(),
        201,
    );
    let secret = key["secret"].as_str().unwrap();
    let id = build.to_string();
    assert_eq!(
        read(&app, &root, &format!("builds/{build}"), secret)["id"],
        id
    );
    assert_eq!(
        read(&app, &root, &format!("builds/{build}/log"), secret)["chunks"],
        json!([])
    );
    let history = read(&app, &root, "history?branch=topic&limit=1", secret);
    assert_eq!(history["items"][0]["kind"], "build");
    assert_eq!(history["items"][0]["build"]["id"], id);
    assert_eq!(
        reference_build(&app, &root, "branches", ("name", json!("topic")), secret)["id"],
        id
    );
    assert_eq!(
        reference_build(&app, &root, "pull-requests", ("number", json!(42)), secret)["id"],
        id
    );
}
