//! Each reader hides and shows session tabs for that reader only.

use axum::body::Body;
use axum::http::{Method, Request};
use serde_json::{Value, json};

use super::support::{Fixture, OTHER, PROJECT, Reader, get, one, post, request, sessions};

#[tokio::test]
async fn readers_hide_and_show_only_their_own_tabs_of_project_sessions() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let session = fixture.start(Reader::Member).await;
    let newer = fixture
        .add_session(Reader::Admin, &session, "Another task")
        .await;
    for _ in 0..2 {
        fixture
            .response(
                tab(Method::PUT, Some(Reader::Reviewer), &session, true),
                204,
            )
            .await;
    }
    let send = format!("{}/messages", one(PROJECT, &session));
    fixture
        .response(
            post(Reader::Member, &send, json!({"body": "Next step"})),
            201,
        )
        .await;
    assert_eq!(
        flags(&fixture, Reader::Reviewer, &session).await,
        json!({"list": [[newer["id"], false], [session["id"], true]], "read": true})
    );
    assert_eq!(
        flags(&fixture, Reader::Member, &session).await,
        json!({"list": [[newer["id"], false], [session["id"], false]], "read": false})
    );
    for _ in 0..2 {
        fixture
            .response(
                tab(Method::DELETE, Some(Reader::Reviewer), &session, true),
                204,
            )
            .await;
    }
    assert_eq!(
        flags(&fixture, Reader::Reviewer, &session).await,
        json!({"list": [[newer["id"], false], [session["id"], false]], "read": false})
    );
    for method in [Method::PUT, Method::DELETE] {
        fixture
            .response(tab(method, Some(Reader::NoGitHub), &session, true), 204)
            .await;
    }
    let elsewhere = fixture
        .create_branch(OTHER, Reader::Member, "main", "Other task")
        .await["session"]
        .clone();
    let mut refusals = Vec::new();
    for method in [Method::PUT, Method::DELETE] {
        for (reader, target, csrf) in [
            (None, &session, true),
            (Some(Reader::Member), &session, false),
            (Some(Reader::Member), &elsewhere, true),
        ] {
            let (status, body) = fixture
                .exchange(tab(method.clone(), reader, target, csrf))
                .await;
            refusals.push((method.to_string(), status, body["error"]["reason"].clone()));
        }
    }
    let expected: Vec<_> = ["PUT", "DELETE"]
        .into_iter()
        .flat_map(|method| {
            [
                (401, "unauthenticated"),
                (403, "csrf-rejected"),
                (404, "not-found"),
            ]
            .map(|(status, reason)| (method.to_owned(), status, json!(reason)))
        })
        .collect();
    assert_eq!(refusals, expected);
}

/// A hide or a show of `session`'s tab, always through the path of the project.
fn tab(method: Method, reader: Option<Reader>, session: &Value, csrf: bool) -> Request<Body> {
    request(
        method,
        reader,
        &format!("{}/hidden", one(PROJECT, session)),
        csrf,
    )
    .body(Body::empty())
    .unwrap()
}

/// The reader's `hidden` flags: each session of the branch list, newest first, and the read
/// of `session`.
async fn flags(fixture: &Fixture, reader: Reader, session: &Value) -> Value {
    let list = format!(
        "{}?branch={}",
        sessions(PROJECT),
        session["branch"].as_str().unwrap()
    );
    let page = fixture.response(get(Some(reader), &list), 200).await;
    let read = fixture
        .response(get(Some(reader), &one(PROJECT, session)), 200)
        .await;
    let list: Vec<_> = page["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| json!([item["id"], item["hidden"]]))
        .collect();
    json!({"list": list, "read": read["hidden"]})
}
