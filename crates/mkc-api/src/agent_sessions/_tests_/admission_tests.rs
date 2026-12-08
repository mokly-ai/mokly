//! Start authorization order, strict bodies, and the shared message text rule.

use std::collections::HashMap;

use axum::body::Body;
use axum::http::{Method, header};
use diesel::{QueryDsl, RunQueryDsl};
use mkc_db::schema::agent_sessions::{
    agent_branches, agent_session_events, agent_session_messages, agent_sessions,
};
use mkc_domain::values::Visibility;
use mkc_store_interface::store::Callback;
use serde_json::json;
use uuid::Uuid;

use crate::agent_sessions::input::Action;
use crate::error::ApiError;
use crate::operation::Operation;

use super::seed::disconnect_installation;
use super::support::{Fixture, OTHER, PROJECT, Reader, branch, branches, post, request};

#[test]
fn start_branch_rejects_invalid_git_names() {
    let params = HashMap::from([("projectId".to_owned(), PROJECT.to_string())]);
    let names = ["bad branch", "..", "feature//one", "-x"];
    let rejected: Vec<_> = names
        .into_iter()
        .filter(|start_branch| {
            let input = json!({"startBranch": start_branch, "message": "Task"}).to_string();
            matches!(
                Action::parse(Operation::CreateAgentBranch, &params, input.as_bytes(), ""),
                Err(ApiError::ValidationFailed)
            )
        })
        .collect();
    assert_eq!(rejected, names);
}

#[tokio::test]
async fn starts_check_auth_csrf_body_access_role_plan_github_and_repository_in_order() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Owner).await;
    let starts = [
        (
            branches(PROJECT),
            json!({"startBranch": "main", "message": "First task"}),
        ),
        (
            format!("{}/sessions", branch(PROJECT, &session["agentBranchId"])),
            json!({"message": "Another task"}),
        ),
    ];
    for (path, command) in &starts {
        let command = command.to_string();
        for (reader, csrf, content_type, bytes, status, reason) in [
            (None, false, "text/plain", "{", 401, "unauthenticated"),
            (
                Some(Reader::Owner),
                false,
                "text/plain",
                "{",
                403,
                "csrf-rejected",
            ),
            (
                Some(Reader::Owner),
                true,
                "text/plain",
                command.as_str(),
                400,
                "validation-failed",
            ),
            (
                Some(Reader::Outsider),
                true,
                "application/json",
                "{",
                400,
                "validation-failed",
            ),
            (
                Some(Reader::Outsider),
                true,
                "application/json",
                command.as_str(),
                404,
                "not-found",
            ),
            (
                Some(Reader::Reviewer),
                true,
                "application/json",
                command.as_str(),
                403,
                "permission-denied",
            ),
            (
                Some(Reader::DirectReviewer),
                true,
                "application/json",
                command.as_str(),
                403,
                "permission-denied",
            ),
            (
                Some(Reader::NoGitHub),
                true,
                "application/json",
                command.as_str(),
                403,
                "permission-denied",
            ),
        ] {
            let input = request(Method::POST, reader, path, csrf)
                .header(header::CONTENT_TYPE, content_type)
                .body(Body::from(bytes.to_owned()))
                .unwrap();
            assert_eq!(
                fixture.response(input, status).await["error"]["reason"],
                reason
            );
        }
        let too_large = request(Method::POST, Some(Reader::Owner), path, true)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(" ".repeat(16_385)))
            .unwrap();
        assert_eq!(
            fixture.response(too_large, 413).await["error"]["reason"],
            "payload-too-large"
        );
    }
    fixture
        .store
        .transaction(&mut Callback(&mut disconnect_installation))
        .unwrap();
    for (path, command) in &starts {
        let repository = fixture
            .response(post(Reader::Owner, path, command.clone()), 403)
            .await;
        assert_eq!(repository["error"]["reason"], "permission-denied");
    }
    assert_eq!(stored(&fixture), [1, 1, 1, 1]);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    for (path, command) in &starts {
        let role = fixture
            .response(post(Reader::Reviewer, path, command.clone()), 403)
            .await;
        assert_eq!(role["error"]["reason"], "permission-denied");
        for reader in [Reader::Owner, Reader::NoGitHub] {
            let plan = fixture
                .response(post(reader, path, command.clone()), 400)
                .await;
            assert_eq!(plan["error"]["reason"], "plan-required");
            assert_eq!(
                plan["error"]["data"],
                json!({"requiredPlan": "team", "feature": "private-projects"})
            );
        }
    }
}

/// The numbers of stored agent branches, sessions, messages and session events.
fn stored(fixture: &Fixture) -> [i64; 4] {
    let mut db = fixture.connection();
    [
        agent_branches::table.count().get_result(&mut db).unwrap(),
        agent_sessions::table.count().get_result(&mut db).unwrap(),
        agent_session_messages::table
            .count()
            .get_result(&mut db)
            .unwrap(),
        agent_session_events::table
            .count()
            .get_result(&mut db)
            .unwrap(),
    ]
}

#[tokio::test]
async fn starts_require_strict_bodies_valid_branches_and_nonblank_messages() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let path = branches(PROJECT);
    for input in [
        json!({"startBranch": "main", "message": "Task", "agent": "codex"}),
        json!({"startBranch": "main", "message": "Task", "publicationId": Uuid::nil()}),
        json!({"startBranch": "main", "message": "Task", "name": 7}),
        json!({"startBranch": "main", "message": "Task", "name": null}),
        json!({"startBranch": "main"}),
        json!(["main", "Task"]),
        json!({"startBranch": "bad\nbranch", "message": "Task"}),
        json!({"startBranch": "", "message": "Task"}),
        json!({"startBranch": "main", "message": "\n\u{2003}\t"}),
        json!({"startBranch": "main", "message": ""}),
    ] {
        let error = fixture
            .response(post(Reader::Owner, &path, input), 400)
            .await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
    let body = "a".repeat(16_001);
    let created = fixture
        .create_branch(PROJECT, Reader::Owner, "feature/new", &body)
        .await;
    let path = format!("{}/sessions", branch(PROJECT, &created["branch"]["id"]));
    for input in [
        json!({"message": "\n\u{2003}\t"}),
        json!({"message": ""}),
        json!({"message": "Task", "startBranch": "main"}),
        json!({}),
        json!(["Task"]),
    ] {
        let error = fixture
            .response(post(Reader::Owner, &path, input), 400)
            .await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
    let session = fixture
        .add_session(Reader::Member, &created["session"], &body)
        .await;
    assert_eq!(session["lastSequence"], 1);
    let id = &created["branch"]["id"];
    for path in [
        format!("{}/sessions", branch(OTHER, id)),
        format!("{}/sessions", branch(PROJECT, &json!(Uuid::nil()))),
    ] {
        let error = fixture
            .response(post(Reader::Member, &path, json!({"message": "Task"})), 404)
            .await;
        assert_eq!(error["error"]["reason"], "not-found");
    }
}
