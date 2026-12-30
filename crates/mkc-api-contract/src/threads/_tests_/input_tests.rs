//! Checks of the thread bodies that one field alone cannot make.

#![allow(clippy::unwrap_used)]

use serde_json::{Value, json};

use super::*;

fn create(body: Value) -> Option<CreateThread> {
    serde_json::from_value::<CreateThread>(body)
        .ok()?
        .validated()
        .ok()
}

fn open(body: Value) -> Option<OpenedReference> {
    serde_json::from_value::<OpenThread>(body)
        .ok()?
        .reference()
        .ok()
}

fn update(body: Value) -> Option<UpdateThread> {
    serde_json::from_value::<UpdateThread>(body)
        .ok()?
        .validated()
        .ok()
}

#[test]
fn a_create_needs_a_title_or_a_message() {
    assert!(create(json!({})).is_none());
    assert!(create(json!({"startBranch": "main"})).is_none());
    assert!(create(json!({"message": " \n"})).is_none());
    assert!(create(json!({"title": "Pricing", "message": " "})).is_none());
    assert!(create(json!({"title": null, "message": "Fix"})).is_none());
    let both = create(json!({"title": "Pricing", "message": " Fix it "})).unwrap();
    assert_eq!(both.title.as_deref(), Some("Pricing"));
    assert_eq!(both.message.as_deref(), Some(" Fix it "));
    assert!(create(json!({"message": "Fix"})).unwrap().title.is_none());
}

#[test]
fn each_field_of_a_message_needs_the_message() {
    let fields = [
        ("model", json!("opus")),
        ("effort", json!("high")),
        ("attachments", json!([])),
        (
            "context",
            json!({"place": {"kind": "branch", "name": "main"}}),
        ),
    ];
    for (field, value) in fields {
        let body = json!({"title": "Pricing", field: value});
        assert!(create(body).is_none(), "{field}");
    }
    let sent = create(json!({"message": "Fix", "model": "opus", "attachments": []})).unwrap();
    assert_eq!(sent.attachments, Some(vec![]));
}

#[test]
fn a_title_is_stored_with_single_spaces_and_a_limit() {
    let title = |text: &str| update(json!({"title": text})).and_then(|body| body.title);
    assert_eq!(
        title("  Pricing \t table\non mobile ").as_deref(),
        Some("Pricing table on mobile")
    );
    let longest = "é".repeat(MAX_TITLE_CHARACTERS);
    assert_eq!(title(&format!(" {longest} ")), Some(longest.clone()));
    for refused in ["", " \n ", "a\u{7}b", &format!("{longest}é")] {
        assert_eq!(title(refused), None, "{refused:?}");
    }
}

#[test]
fn an_open_names_one_reference() {
    assert_eq!(
        open(json!({"branch": "alex/retry"})),
        Some(OpenedReference::Branch("alex/retry".into()))
    );
    assert_eq!(
        open(json!({"pullRequest": 7})),
        Some(OpenedReference::PullRequest(7))
    );
    for refused in [
        json!({}),
        json!({"branch": "a", "pullRequest": 7}),
        json!({"pullRequest": 0}),
        json!({"branch": null}),
    ] {
        assert_eq!(open(refused.clone()), None, "{refused}");
    }
}

#[test]
fn an_update_changes_one_field_or_more() {
    assert!(update(json!({})).is_none());
    assert!(update(json!({"archived": null})).is_none());
    assert!(update(json!({"state": "archived"})).is_none());
    let archived = update(json!({"archived": false})).unwrap();
    assert_eq!(archived.archived, Some(false));
    let all = update(json!({"title": "A", "branch": "b", "archived": true})).unwrap();
    assert_eq!(
        (all.title.as_deref(), all.branch.as_deref(), all.archived),
        (Some("A"), Some("b"), Some(true))
    );
}
