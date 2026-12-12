//! Member visibility and branch-scoped session pagination.

use axum::body::Body;
use axum::http::Method;
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::store::Callback;
use serde_json::json;

use super::support::{
    Fixture, NOW, OTHER, PROJECT, Reader, action, branch, branches, get, one, post, request,
    sessions,
};

#[tokio::test]
async fn editors_start_sessions_and_only_members_read_them() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    for starter in [
        Reader::Owner,
        Reader::Admin,
        Reader::Member,
        Reader::DirectMember,
    ] {
        let session = fixture.start(starter).await;
        fixture.finish_sandbox_starts();
        assert_eq!(
            session,
            json!({
                "id": session["id"], "projectId": PROJECT,
                "agentBranchId": session["agentBranchId"], "branch": session["branch"],
                "title": null, "agent": "claude", "starter": starter.view(),
                "createdAt": NOW, "lastSequence": 1, "hidden": false, "activity": "waiting",
                "credits": null,
            })
        );
        let path = one(PROJECT, &session);
        for reviewer in [Reader::Reviewer, Reader::DirectReviewer] {
            assert_eq!(
                fixture.response(get(Some(reviewer), &path), 200).await,
                session
            );
        }
        let anonymous = fixture.response(get(None, &path), 404).await;
        assert_eq!(anonymous["error"]["reason"], "not-found");
        let cross_project = fixture
            .response(get(Some(starter), &one(OTHER, &session)), 404)
            .await;
        assert_eq!(cross_project["error"]["reason"], "not-found");
        fixture.discard_waiting_message(&session);
    }
    for (reader, status, reason) in [
        (Reader::Reviewer, 403, "permission-denied"),
        (Reader::DirectReviewer, 403, "permission-denied"),
        (Reader::Outsider, 404, "not-found"),
    ] {
        let response = fixture
            .response(
                post(
                    reader,
                    &branches(PROJECT),
                    json!({"startBranch": "main", "message": "Change the title"}),
                ),
                status,
            )
            .await;
        assert_eq!(response["error"]["reason"], reason);
    }
    let public = fixture
        .response(get(None, &format!("/v1/projects/{}", PROJECT.0)), 200)
        .await;
    assert_eq!(public["visibility"], "public");
}

#[tokio::test]
async fn public_project_session_routes_hide_sessions_from_signed_in_outsiders() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Member).await;
    let path = one(PROJECT, &session);
    let branch_path = branch(PROJECT, &session["agentBranchId"]);
    let list = format!(
        "{}?branch={}",
        sessions(PROJECT),
        session["branch"].as_str().unwrap()
    );
    let outsider = Reader::Outsider;
    let reader = Some(outsider);
    let hidden = format!("{path}/hidden");
    let tab = |method| {
        request(method, reader, &hidden, true)
            .body(Body::empty())
            .unwrap()
    };
    let mut outcomes = Vec::new();
    for (route, request) in [
        ("branch", get(reader, &branch_path)),
        ("branch list", get(reader, &list)),
        ("session", get(reader, &path)),
        ("events", get(reader, &format!("{path}/events"))),
        (
            "add session",
            post(
                outsider,
                &format!("{branch_path}/sessions"),
                json!({"message": "Another task"}),
            ),
        ),
        (
            "send",
            post(
                outsider,
                &format!("{path}/messages"),
                json!({"body": "Change the title"}),
            ),
        ),
        ("stop", action(outsider, &format!("{path}/stop"))),
        ("hide", tab(Method::PUT)),
        ("show", tab(Method::DELETE)),
        (
            "name suggestion",
            get(reader, &format!("{}/name-suggestion", branches(PROJECT))),
        ),
    ] {
        let (status, body) = fixture.exchange(request).await;
        outcomes.push((route, status, body["error"]["reason"].clone()));
    }
    assert_eq!(
        outcomes,
        [
            "branch",
            "branch list",
            "session",
            "events",
            "add session",
            "send",
            "stop",
            "hide",
            "show",
            "name suggestion"
        ]
        .map(|route| (route, 404, json!("not-found")))
    );
}

#[tokio::test]
async fn starts_a_session_on_a_private_team_project() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            let mut workspace = queries.organization(project.organization_id)?.unwrap();
            workspace.plan = Plan::Team;
            queries.save_organization(&workspace)?;
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    let session = fixture.start(Reader::Member).await;
    assert_eq!(session["projectId"], json!(PROJECT));
    let extra = fixture
        .add_session(Reader::DirectMember, &session, "Another task")
        .await;
    assert_eq!(extra["agentBranchId"], session["agentBranchId"]);
    assert_eq!(extra["starter"], Reader::DirectMember.view());
}

#[tokio::test]
async fn branch_pages_keep_all_sessions_and_scope_the_cursor() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let old = fixture.start(Reader::Owner).await;
    let new = fixture
        .add_session(Reader::Admin, &old, "Another task")
        .await;
    fixture.start(Reader::Owner).await;
    let list = format!(
        "{}?branch={}&limit=1",
        sessions(PROJECT),
        old["branch"].as_str().unwrap()
    );
    let first = fixture
        .response(get(Some(Reader::DirectReviewer), &list), 200)
        .await;
    assert_eq!(first["items"], json!([new]));
    let cursor = first["nextCursor"].as_str().unwrap();
    let page = fixture
        .response(
            get(
                Some(Reader::DirectReviewer),
                &format!("{list}&cursor={cursor}"),
            ),
            200,
        )
        .await;
    assert_eq!(page, json!({"items": [old], "nextCursor": null}));
    for path in [
        format!("{}?branch=different&cursor={cursor}", sessions(PROJECT)),
        format!(
            "{}?branch={}&cursor={cursor}",
            sessions(OTHER),
            old["branch"].as_str().unwrap()
        ),
        sessions(PROJECT),
    ] {
        let error = fixture.response(get(Some(Reader::Owner), &path), 400).await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
    for name in ["feat/review", "unknown"] {
        let empty = fixture
            .response(
                get(
                    Some(Reader::Owner),
                    &format!("{}?branch={name}", sessions(PROJECT)),
                ),
                200,
            )
            .await;
        assert_eq!(empty, json!({"items": [], "nextCursor": null}));
    }
}
