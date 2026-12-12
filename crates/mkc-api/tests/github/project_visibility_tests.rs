//! Project visibility choices through the create-project API.

use mkc_domain::ids::OrganizationId;
use mkc_domain::values::Plan;
use reqwest::Method;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::installed::seed_installed_repository;

use super::harness::{Harness, json as response_json};

#[test]
fn team_can_create_an_explicitly_public_cli_project() {
    let Some((app, workspace)) = workspace_on(Plan::Team) else {
        return;
    };
    let created = create(
        &app,
        workspace,
        &json!({
            "name": "CLI catalogue",
            "slug": "cli-catalogue",
            "repository": "mokly/cli-catalogue",
            "configPath": "mokly.config.json",
            "visibility": "public",
        }),
        201,
    );
    assert_eq!(created["visibility"], "public");
}

#[test]
fn team_can_create_an_explicitly_private_installed_project() {
    let Some((app, workspace)) = workspace_on(Plan::Team) else {
        return;
    };
    let mut input = installed_input(&app, workspace);
    input["visibility"] = json!("private");
    let created = create(&app, workspace, &input, 201);
    assert_eq!(created["visibility"], "private");
}

#[test]
fn free_refuses_private_project_creation_and_allows_a_public_retry() {
    let Some((app, workspace)) = workspace_on(Plan::Free) else {
        return;
    };
    let mut input = installed_input(&app, workspace);
    input["visibility"] = json!("private");
    let refused = create(&app, workspace, &input, 400);
    assert_eq!(refused["error"]["reason"], "plan-required");
    assert_eq!(
        refused["error"]["data"],
        json!({"requiredPlan": "team", "feature": "private-projects"})
    );
    app.queries(&mut |queries| {
        assert!(queries.projects(workspace)?.is_empty());
        Ok(())
    });

    input["visibility"] = json!("public");
    let created = create(&app, workspace, &input, 201);
    assert_eq!(created["visibility"], "public");
}

fn workspace_on(plan: Plan) -> Option<(Harness, OrganizationId)> {
    let mut app = Harness::start()?;
    app.sign_in();
    let workspace = app.workspace("Project visibility");
    let id = workspace["id"]
        .as_str()
        .unwrap()
        .parse::<Uuid>()
        .unwrap()
        .into();
    app.queries(&mut |queries| {
        let mut workspace = queries.organization(id)?.unwrap();
        workspace.plan = plan;
        queries.save_organization(&workspace)
    });
    Some((app, id))
}

fn installed_input(app: &Harness, workspace: OrganizationId) -> Value {
    let mut repository = None;
    app.queries(&mut |queries| {
        repository = Some(seed_installed_repository(
            queries,
            workspace,
            "mokly/catalogue",
        )?);
        Ok(())
    });
    json!({
        "name": "Catalogue",
        "slug": "catalogue",
        "repositoryId": repository.unwrap().0,
        "configPath": "mokly.config.json",
    })
}

fn create(app: &Harness, workspace: OrganizationId, input: &Value, status: u16) -> Value {
    response_json(
        app.request(
            Method::POST,
            &format!("/v1/workspaces/{workspace}/projects"),
        )
        .json(input)
        .send()
        .unwrap(),
        status,
    )
}
