//! Project reads with branch sandboxes enabled and cloud builds disabled.

use mkc_auth::runtime::Runtime;
use mkc_domain::values::Role;
use reqwest::Method;
use serde_json::{Value, json};

use super::harness::Harness;
use super::harness_data::{principal, seed_principal};
use super::lifecycle_support::{create_project, invite_reviewer};
use super::review_fixes_support::create_workspace;

#[test]
fn project_reads_report_the_agent_start_right_of_each_grant_without_builds() {
    let app = Harness::start().expect("Postgres is required for project reads");
    let configuration = app.json(
        app.anonymous(Method::GET, "/v1/configuration")
            .send()
            .unwrap(),
        200,
    );
    assert_eq!(configuration["branchSandboxes"], true);

    let workspace = create_workspace(&app, "Agent access");
    let project = create_project(
        &app,
        &workspace,
        "Agent access",
        "agent-access",
        "mokly/agent-access",
    );
    let by_id = format!("/v1/projects/{}", project["id"].as_str().unwrap());
    let by_slug = format!(
        "/v1/workspaces/by-slug/{}/projects/agent-access",
        project["workspaceSlug"].as_str().unwrap()
    );
    let grants = format!("{by_id}/members");

    let direct_member = principal("direct-member@example.com");
    let direct_reviewer = principal("direct-reviewer@example.com");
    let now = app.runtime.now();
    app.queries(&mut |queries| {
        seed_principal(queries, &direct_member, "Direct member", now).unwrap();
        seed_principal(queries, &direct_reviewer, "Direct reviewer", now).unwrap();
    });
    invite_reviewer(&app, &workspace);

    let mut start_rights = Vec::new();
    for (case, actor, role) in [
        ("direct member", &direct_member, Role::Member),
        ("elevated workspace reviewer", &app.reviewer, Role::Member),
        ("direct reviewer", &direct_reviewer, Role::Reviewer),
    ] {
        app.json(
            app.request(Method::POST, &grants)
                .json(&json!({"userId": actor.user, "role": role}))
                .send()
                .unwrap(),
            201,
        );
        for path in [&by_id, &by_slug] {
            let project = app.json(
                app.request_as(Method::GET, path, actor).send().unwrap(),
                200,
            );
            assert_eq!(project["repositoryConnected"], true, "{case} at {path}");
            assert_eq!(project["buildsAvailable"], false, "{case} at {path}");
            assert_eq!(project["canRequestBuilds"], false, "{case} at {path}");
            start_rights.push(project["canStartAgents"].clone());
        }
    }
    assert_eq!(
        start_rights,
        [true, true, true, true, false, false].map(Value::Bool),
        "project reads by ID and slug, for a direct member, an elevated reviewer, and a direct reviewer"
    );
}
