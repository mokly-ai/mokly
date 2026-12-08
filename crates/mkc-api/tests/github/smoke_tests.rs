//! Complete sign-in, installation, project and six-event lifecycle over HTTP.

use mkc_store_interface::github_check::CheckRun;
use mkc_store_interface::github_state::DeliveryStatus;
use reqwest::Method;
use serde_json::{Value, json};
use uuid::Uuid;

use super::fixtures;
use super::harness::{Harness, json as response_json};

#[test]
fn recorded_app_completes_sign_in_installation_and_event_lifecycle() {
    let Some(mut app) = Harness::start() else {
        return;
    };
    app.sign_in();
    app.send("installation", "installation", DeliveryStatus::Done);
    let project = app.install_project();
    app.send(
        "installation_repositories",
        "repositories",
        DeliveryStatus::Done,
    );
    app.send("pull_request", "pull_request", DeliveryStatus::Done);
    app.send("push", "push", DeliveryStatus::Done);
    let mut check = CheckRun {
        id: Uuid::now_v7(),
        project_id: project.id,
        repository_id: project.repository,
        github_id: 4,
        head_sha: "a".repeat(40),
        external_id: "publication-fixture".into(),
        rerequested: false,
    };
    app.queries(&mut |queries| {
        assert_eq!(
            queries
                .github_project_repository(project.id)?
                .map(|repository| repository.id),
            Some(project.repository)
        );
        let pulls = queries.github_pull_requests(project.repository)?;
        assert_eq!(pulls.len(), 1);
        assert_eq!(pulls[0].number, 42);
        assert!(pulls[0].open);
        let branch = &queries.github_branches(project.repository)?[0];
        assert_eq!(branch.head_sha, Some("a".repeat(40)));
        assert_eq!(
            branch.committed_at,
            Some("2026-09-16T12:00:00Z".parse().unwrap())
        );
        queries.save_github_check(&check)?;
        Ok(())
    });
    for event in ["check_suite", "check_run"] {
        app.send(event, event, DeliveryStatus::Done);
        app.queries(&mut |queries| {
            assert!(queries.github_check(4)?.unwrap().rerequested);
            check.rerequested = false;
            queries.save_github_check(&check)?;
            Ok(())
        });
    }
    let mut foreign: Value = serde_json::from_slice(&fixtures::delivery("check_run")).unwrap();
    foreign["check_run"]["app"]["id"] = json!(999);
    let id = Uuid::now_v7();
    assert_eq!(
        app.webhook(id, "check_run", serde_json::to_vec(&foreign).unwrap(), true)
            .status(),
        202
    );
    app.wait_delivery(id, DeliveryStatus::Ignored);
    app.queries(&mut |queries| {
        assert!(!queries.github_check(4)?.unwrap().rerequested);
        Ok(())
    });
    app.github.mode.lock().unwrap().branch_deleted = true;
    app.send("push", "push", DeliveryStatus::Done);
    app.queries(&mut |queries| {
        let branch = &queries.github_branches(project.repository)?[0];
        assert_eq!((&branch.head_sha, branch.committed_at), (&None, None));
        Ok(())
    });
    app.github.mode.lock().unwrap().suspended = true;
    app.send("installation", "suspend", DeliveryStatus::Done);
    app.queries(&mut |queries| {
        assert!(
            !queries
                .github_installation(project.installation)?
                .unwrap()
                .active
        );
        assert!(
            !queries
                .github_repository(project.repository)?
                .unwrap()
                .active
        );
        assert!(queries.project(project.id)?.is_some());
        Ok(())
    });
    app.github.mode.lock().unwrap().suspended = false;
    app.send("installation", "installation", DeliveryStatus::Done);
    app.queries(&mut |queries| {
        assert!(
            queries
                .github_installation(project.installation)?
                .unwrap()
                .connected
        );
        Ok(())
    });
    assert_eq!(
        app.request(
            Method::DELETE,
            &format!("/v1/github/installations/{}", project.installation)
        )
        .send()
        .unwrap()
        .status(),
        204
    );
    app.send(
        "installation_repositories",
        "repositories",
        DeliveryStatus::Done,
    );
    app.queries(&mut |queries| {
        assert!(
            !queries
                .github_installation(project.installation)?
                .unwrap()
                .connected
        );
        assert!(queries.project(project.id)?.is_some());
        Ok(())
    });
    let list = response_json(
        app.request(Method::GET, "/v1/github/installations")
            .send()
            .unwrap(),
        200,
    );
    assert!(list["items"].as_array().unwrap().is_empty());
    app.github.mode.lock().unwrap().uninstalled = true;
    app.send("installation", "uninstall", DeliveryStatus::Done);
    app.queries(&mut |queries| {
        assert!(
            !queries
                .github_installation(project.installation)?
                .unwrap()
                .active
        );
        Ok(())
    });
    assert_eq!(
        app.request(Method::DELETE, "/v1/github/connection")
            .send()
            .unwrap()
            .status(),
        204
    );
    app.queries(&mut |queries| {
        assert!(queries.user_github_identity(app.user)?.is_none());
        assert!(queries.user(app.user)?.is_some());
        Ok(())
    });
    println!(
        "GitHub smoke: identity reuse, PKCE, installation proof, projects, all six events, disconnection and uninstall passed"
    );
}
