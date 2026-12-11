//! Config path detection through the running API, its store and the recorded GitHub.

use mkc_domain::ids::{OrganizationId, ProjectId, RepositoryId};
use mkc_domain::values::Role;
use reqwest::Method;
use serde_json::{Value, json};
use uuid::Uuid;

use crate::installed::seed_installed_repository;

use super::harness::{Harness, json as response_json};

fn config_paths(app: &Harness, repository: RepositoryId, status: u16) -> Value {
    response_json(
        app.request(
            Method::GET,
            &format!("/v1/github/repositories/{repository}/config-paths"),
        )
        .send()
        .unwrap(),
        status,
    )
}

fn workspace_of(app: &Harness, project: ProjectId) -> OrganizationId {
    let mut workspace = None;
    app.queries(&mut |queries| {
        workspace = Some(queries.project(project)?.unwrap().organization_id);
        Ok(())
    });
    workspace.unwrap()
}

fn set_role(app: &Harness, workspace: OrganizationId, role: Role) {
    app.queries(&mut |queries| {
        let mut member = queries
            .members(workspace)?
            .into_iter()
            .find(|member| member.user_id == Some(app.user))
            .unwrap();
        member.role = role;
        queries.save_member(&member)?;
        Ok(())
    });
}

#[test]
fn the_default_branch_head_answers_its_configs_or_an_empty_or_limited_read() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    let project = app.install_project();
    app.github.mode.lock().unwrap().exact_branch_reads = true;
    assert_eq!(
        config_paths(&app, project.repository, 200),
        json!({
            "paths": [
                "apps/web/mokly.config.json",
                "packages/emails/mokly.config.json",
                "packages/ui/mokly.config.json",
            ],
            "complete": true,
        })
    );
    {
        let mut mode = app.github.mode.lock().unwrap();
        mode.tree_paths = Some(vec![
            "packages/site/mokly.config.json".into(),
            "mokly.config.json".into(),
        ]);
        mode.tree_truncated = true;
    }
    assert_eq!(
        config_paths(&app, project.repository, 200),
        json!({
            "paths": ["mokly.config.json", "packages/site/mokly.config.json"],
            "complete": false,
        })
    );
    app.github.mode.lock().unwrap().branch_deleted = true;
    assert_eq!(
        config_paths(&app, project.repository, 200),
        json!({"paths": [], "complete": true})
    );
    {
        let mut mode = app.github.mode.lock().unwrap();
        mode.branch_deleted = false;
        mode.branch_status = Some(429);
    }
    let limited = config_paths(&app, project.repository, 429);
    assert_eq!(limited["error"]["reason"], "rate-limited");
}

#[test]
fn a_paged_unknown_foreign_reviewer_or_inactive_read_is_refused_before_github() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    let project = app.install_project();
    let workspace = workspace_of(&app, project.id);
    let paged = response_json(
        app.request(
            Method::GET,
            &format!(
                "/v1/github/repositories/{}/config-paths?limit=5",
                project.repository
            ),
        )
        .send()
        .unwrap(),
        400,
    );
    assert_eq!(paged["error"]["reason"], "validation-failed");
    let unknown = config_paths(&app, RepositoryId(Uuid::now_v7()), 404);
    assert_eq!(unknown["error"]["reason"], "not-found");
    let foreign = app.workspace("Foreign workspace");
    let foreign: OrganizationId = foreign["id"]
        .as_str()
        .unwrap()
        .parse::<Uuid>()
        .unwrap()
        .into();
    let mut seeded = None;
    app.queries(&mut |queries| {
        seeded = Some(seed_installed_repository(
            queries,
            foreign,
            "fixture-org/foreign",
        )?);
        let member = queries
            .members(foreign)?
            .into_iter()
            .find(|member| member.user_id == Some(app.user))
            .unwrap();
        queries.delete_member(member.id)?;
        Ok(())
    });
    let outside = config_paths(&app, seeded.unwrap(), 404);
    assert_eq!(outside["error"]["reason"], "not-found");
    set_role(&app, workspace, Role::Reviewer);
    let reviewer = config_paths(&app, project.repository, 403);
    assert_eq!(reviewer["error"]["reason"], "permission-denied");
    set_role(&app, workspace, Role::Owner);
    app.queries(&mut |queries| {
        let mut repository = queries.github_repository(project.repository)?.unwrap();
        repository.active = false;
        queries.save_github_repository(&repository)?;
        Ok(())
    });
    let inactive = config_paths(&app, project.repository, 404);
    assert_eq!(inactive["error"]["reason"], "not-found");
    assert!(app.github.mode.lock().unwrap().branch_paths.is_empty());
}
