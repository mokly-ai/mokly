//! Session admission checks, member visibility, and branch pagination.

use axum::body::Body;
use axum::http::{Method, header};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::store::Callback;
use serde_json::json;
use uuid::Uuid;

use super::support::{
    Fixture, NOW, OTHER, OTHER_READY, PROJECT, READY, Reader, UPLOADING, action, get, one, post,
    request, sessions,
};

#[tokio::test]
async fn editors_start_sessions_and_only_members_read_them() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    for (starter, agent) in [
        (Reader::Owner, "claude"),
        (Reader::Admin, "codex"),
        (Reader::Member, "claude"),
        (Reader::DirectMember, "codex"),
    ] {
        let session = fixture.start(starter, READY, agent).await;
        assert_eq!(
            session,
            json!({
                "id": session["id"], "projectId": PROJECT, "branch": "feat/review", "startCommit": "a".repeat(64),
                "startPublicationId": READY, "agent": agent, "starter": starter.view(), "createdAt": NOW,
                "endedAt": null, "endCause": null, "endedBy": null, "lastSequence": 0,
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
        let ended = fixture
            .response(action(starter, &format!("{path}/end")), 200)
            .await;
        assert_eq!(ended["endedBy"], starter.view());
    }
    let start = sessions(PROJECT);
    for (reader, status, reason) in [
        (Reader::Reviewer, 403, "permission-denied"),
        (Reader::DirectReviewer, 403, "permission-denied"),
        (Reader::Outsider, 404, "not-found"),
    ] {
        let response = fixture
            .response(
                post(
                    reader,
                    &start,
                    json!({"publicationId": READY, "agent": "codex"}),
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
    let session = fixture.start(Reader::Member, READY, "claude").await;
    let path = one(PROJECT, &session);
    let branch = format!("{}?branch=feat%2Freview", sessions(PROJECT));
    let outsider = Reader::Outsider;
    let reader = Some(outsider);
    let mut outcomes = Vec::new();
    for (route, request) in [
        ("branch list", get(reader, &branch)),
        ("session", get(reader, &path)),
        ("events", get(reader, &format!("{path}/events"))),
        (
            "send",
            post(
                outsider,
                &format!("{path}/messages"),
                json!({"body": "Change the title"}),
            ),
        ),
        ("stop", action(outsider, &format!("{path}/stop"))),
    ] {
        let (status, body) = fixture.exchange(request).await;
        outcomes.push((route, status, body["error"]["reason"].clone()));
    }
    assert_eq!(
        outcomes,
        ["branch list", "session", "events", "send", "stop"].map(|route| (
            route,
            404,
            json!("not-found")
        ))
    );
}

#[tokio::test]
async fn start_checks_auth_csrf_body_publication_and_plan_in_order() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let path = sessions(PROJECT);
    let command = json!({"publicationId": READY, "agent": "claude"}).to_string();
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
    ] {
        let input = request(Method::POST, reader, &path, csrf)
            .header(header::CONTENT_TYPE, content_type)
            .body(Body::from(bytes.to_owned()))
            .unwrap();
        assert_eq!(
            fixture.response(input, status).await["error"]["reason"],
            reason
        );
    }
    let too_large = request(Method::POST, Some(Reader::Owner), &path, true)
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from(" ".repeat(16_385)))
        .unwrap();
    assert_eq!(
        fixture.response(too_large, 413).await["error"]["reason"],
        "payload-too-large"
    );
    for input in [
        json!({"publicationId": READY, "agent": "other"}),
        json!({"publicationId": READY, "agent": "claude", "branch": "override"}),
        json!([READY, "claude"]),
    ] {
        let error = fixture
            .response(post(Reader::Owner, &path, input), 400)
            .await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }

    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    for (publication, status, reason) in [
        (OTHER_READY, 404, "not-found"),
        (Uuid::nil().into(), 404, "not-found"),
        (UPLOADING, 400, "validation-failed"),
    ] {
        let error = fixture
            .response(
                post(
                    Reader::Owner,
                    &path,
                    json!({"publicationId": publication, "agent": "claude"}),
                ),
                status,
            )
            .await;
        assert_eq!(error["error"]["reason"], reason);
    }
    let plan = fixture
        .response(
            post(
                Reader::Owner,
                &path,
                json!({"publicationId": READY, "agent": "claude"}),
            ),
            400,
        )
        .await;
    assert_eq!(plan["error"]["reason"], "plan-required");
    assert_eq!(
        plan["error"]["data"],
        json!({"requiredPlan": "team", "feature": "private-projects"})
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

    let session = fixture.start(Reader::Member, READY, "claude").await;
    assert_eq!(session["projectId"], json!(PROJECT));
}

#[tokio::test]
async fn branch_pages_keep_ended_sessions_and_scope_the_cursor() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let old = fixture.start(Reader::Owner, READY, "claude").await;
    let ended = fixture
        .response(
            action(Reader::Owner, &format!("{}/end", one(PROJECT, &old))),
            200,
        )
        .await;
    let new = fixture.start(Reader::Admin, READY, "codex").await;
    let list = format!("{}?branch=feat%2Freview&limit=1", sessions(PROJECT));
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
    assert_eq!(page, json!({"items": [ended], "nextCursor": null}));
    for path in [
        format!("{}?branch=different&cursor={cursor}", sessions(PROJECT)),
        format!("{}?branch=feat%2Freview&cursor={cursor}", sessions(OTHER)),
        sessions(PROJECT),
    ] {
        let error = fixture.response(get(Some(Reader::Owner), &path), 400).await;
        assert_eq!(error["error"]["reason"], "validation-failed");
    }
}
