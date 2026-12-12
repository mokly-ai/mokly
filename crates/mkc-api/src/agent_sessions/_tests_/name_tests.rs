//! Proposed branch names, and the start's choice between a proposed name and a new one.

use mkc_domain::values::Visibility;
use mkc_store_interface::store::Callback;
use serde_json::json;

use super::support::{Fixture, PROJECT, Reader, branches, get, post};

#[tokio::test]
async fn suggestions_skip_taken_names_and_starts_keep_only_free_names_of_the_rule() {
    let Some(fixture) = Fixture::with_colliding_names(true) else {
        return;
    };
    let first = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First task")
        .await;
    fixture.finish_sandbox_starts();
    fixture.discard_waiting_message(&first["session"]);
    assert_eq!(first["branch"]["name"], "editor-3/amsterdam-aaaa");
    let path = format!("{}/name-suggestion", branches(PROJECT));
    let mut suggested = Vec::new();
    for reader in [Reader::Member, Reader::Reviewer] {
        suggested.push(fixture.response(get(Some(reader), &path), 200).await["name"].clone());
    }
    assert_eq!(suggested, ["editor-3/cairo-aaaa", "editor-4/dublin-aaaa"]);
    let error = fixture
        .response(get(Some(Reader::NoGitHub), &path), 403)
        .await;
    assert_eq!(error["error"]["reason"], "permission-denied");
    let mut names = Vec::new();
    for name in [
        suggested[0].clone(),
        json!("editor-3/cairo-aaaa"),
        json!("editor-1/kyoto-abcd"),
        json!("Editor-3/kyoto-abcd"),
        json!("editor-3/madrid-abcd"),
        json!("editor-3/kyoto-abcde"),
        json!("editor-3/kyoto-ABCD"),
        json!("editor-3/seoul-7k2q"),
    ] {
        let command = json!({"startBranch": "main", "message": "Task", "name": name});
        let created = fixture
            .response(post(Reader::Member, &branches(PROJECT), command), 201)
            .await;
        fixture.finish_sandbox_starts();
        fixture.discard_waiting_message(&created["session"]);
        names.push(created["branch"]["name"].clone());
    }
    assert_eq!(
        names,
        [
            "editor-3/cairo-aaaa",
            "editor-3/helsinki-aaaa",
            "editor-3/kyoto-aaaa",
            "editor-3/lisbon-aaaa",
            "editor-3/london-aaaa",
            "editor-3/oslo-aaaa",
            "editor-3/paris-aaaa",
            "editor-3/seoul-7k2q",
        ]
    );
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            let mut project = queries.project(PROJECT)?.unwrap();
            project.visibility = Visibility::Private;
            queries.save_project(&project)
        }))
        .unwrap();
    let mut private = Vec::new();
    for reader in [Reader::Owner, Reader::Reviewer] {
        private.push(fixture.response(get(Some(reader), &path), 200).await["name"].clone());
    }
    assert_eq!(private, ["editor-1/seoul-aaaa", "editor-4/tokyo-aaaa"]);
    let error = fixture
        .response(get(Some(Reader::NoGitHub), &path), 403)
        .await;
    assert_eq!(error["error"]["reason"], "permission-denied");
}
