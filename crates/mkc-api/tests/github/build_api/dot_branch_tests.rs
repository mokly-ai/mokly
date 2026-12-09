//! A build request for a dot branch name is unknown without a GitHub read.

use reqwest::Method;
use serde_json::json;

use super::super::build_provider::RunMode;
use super::super::harness::Harness;
use super::support::refusal;

#[test]
fn a_build_request_for_a_dot_branch_is_not_found_before_any_branch_read() {
    let Some(mut app) = Harness::start_with_build_mode(RunMode::Wait) else {
        return;
    };
    app.sign_in();
    let project = app.install_project();
    let path = format!("/v1/projects/{}/builds", project.id);
    app.github.mode.lock().unwrap().branch_paths.clear();
    for branch in [".", ".."] {
        let response = app
            .request(Method::POST, &path)
            .json(&json!({ "branch": branch }))
            .send()
            .unwrap();
        refusal(response, 404, "not-found");
        let mode = app.github.mode.lock().unwrap();
        assert!(
            mode.branch_paths.is_empty(),
            "{branch}: {:?}",
            mode.branch_paths
        );
    }
}
