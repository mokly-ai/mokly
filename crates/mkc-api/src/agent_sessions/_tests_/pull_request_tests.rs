//! Open pull request and the GitHub facts of the branch read, over Postgres.

use std::sync::Arc;

use chrono::TimeDelta;
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::ids::ProjectId;
use mkc_github_interface::credentials::Secret;
use mkc_github_interface::pull_requests::NewPullRequest;
use mkc_store_interface::error;
use mkc_store_interface::github_refs::{Branch, PullRequest};
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use uuid::Uuid;

use super::pull_request_doubles::{Call, Doubles, opened};
use super::pull_request_support::{ALL, fixture, keep_grant, observed};
use super::seed::REPOSITORY;
use super::support::{Fixture, PROJECT, Reader, action, branch, get};

/// The route of Open pull request of the agent branch `id` in `project`.
pub(super) fn pull_request_of(project: ProjectId, id: &Value) -> String {
    format!("{}/pull-request", branch(project, id))
}

/// The route of Open pull request of the branch in a start answer.
pub(super) fn pull_request_path(created: &Value) -> String {
    pull_request_of(PROJECT, &created["branch"]["id"])
}

fn id(record: &Value) -> Uuid {
    record["id"].as_str().unwrap().parse().unwrap()
}

/// Store `write` as GitHub's events do.
fn store(fixture: &Fixture, write: &mut dyn FnMut(&mut dyn Queries) -> error::Result<()>) {
    fixture.store.transaction(&mut Callback(write)).unwrap();
}

#[tokio::test]
async fn open_pull_request_opens_the_branch_into_its_start_branch_with_the_readers_token() {
    let doubles = Arc::new(Doubles::default());
    let Some(fixture) = fixture(&doubles, ALL) else {
        return;
    };
    let grant = keep_grant(&fixture, Reader::Admin);
    let message = "\n  Fix the header \nThen the footer";
    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", message)
        .await;
    let later = fixture
        .add_session(Reader::Owner, &created["session"], "A later task")
        .await;
    doubles.token(|_| Ok(Secret::new("ghu_fresh".into())));
    let read_path = branch(PROJECT, &created["branch"]["id"]);
    doubles.github(opened(7));

    let answer = fixture
        .response(action(Reader::Admin, &pull_request_path(&created)), 201)
        .await;

    let url = "https://github.com/mokly-ai/mokly/pull/7";
    assert_eq!(answer, json!({"number": 7, "state": "open", "url": url}));
    assert_eq!(doubles.asked(), [grant]);
    let request = |title: &str| NewPullRequest {
        title: title.into(),
        head: created["branch"]["name"].as_str().unwrap().into(),
        base: "main".into(),
        draft: false,
    };
    assert_eq!(
        doubles.sent(),
        [(
            "ghu_fresh".into(),
            "mokly-ai/mokly".into(),
            Call::Create(request("Fix the header"))
        )]
    );
    let read = fixture
        .response(get(Some(Reader::Reviewer), &read_path), 200)
        .await;
    assert_eq!(read["pullRequest"], answer);

    let mut db = fixture.connection();
    for (session, title) in [
        (&created["session"], "Adjust the header"),
        (&later, "Later"),
    ] {
        diesel::update(agent_sessions::table.find(id(session)))
            .set(agent_sessions::title.eq(title))
            .execute(&mut db)
            .unwrap();
    }
    doubles.github(opened(8));
    fixture
        .response(action(Reader::Admin, &pull_request_path(&created)), 201)
        .await;
    assert_eq!(
        doubles.calls(),
        [Call::Create(request("Adjust the header"))]
    );

    db.batch_execute(
        "CREATE FUNCTION reject_pull_request() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'test pull request store failure'; END; $$;
        CREATE TRIGGER reject_pull_request BEFORE INSERT ON github_pull_requests
        FOR EACH ROW EXECUTE FUNCTION reject_pull_request();",
    )
    .unwrap();
    doubles.github(opened(9));
    let unstored = fixture
        .response(action(Reader::Admin, &pull_request_path(&created)), 201)
        .await;
    let read = fixture
        .response(get(Some(Reader::Reviewer), &read_path), 200)
        .await;
    assert_eq!(
        (&unstored["number"], &read["pullRequest"]["number"]),
        (&json!(9), &json!(8))
    );
}

#[tokio::test]
async fn the_start_and_the_branch_read_give_on_github_and_the_pull_request() {
    let doubles = Arc::new(Doubles::default());
    let Some(fixture) = fixture(&doubles, ALL) else {
        return;
    };
    let name = "editor-3/amsterdam-aaaa";
    let tip = |head: Option<&str>, minutes: i64| Branch {
        repository_id: REPOSITORY,
        name: name.into(),
        head_sha: head.map(|head| head.repeat(40)),
        updated_at: observed() + TimeDelta::minutes(minutes),
        committed_at: None,
    };
    store(&fixture, &mut |queries| {
        queries.save_github_branch(&tip(Some("a"), 1))
    });

    let created = fixture
        .create_branch(PROJECT, Reader::Member, "main", "First message")
        .await;

    assert_eq!(created["branch"]["name"], name);
    assert_eq!(
        (
            &created["branch"]["onGitHub"],
            &created["branch"]["pullRequest"]
        ),
        (&json!(true), &Value::Null)
    );
    let path = branch(PROJECT, &created["branch"]["id"]);
    let pull = |number: i64, open: bool, merged: bool| PullRequest {
        repository_id: REPOSITORY,
        number,
        title: "Catalogue".into(),
        author: None,
        open,
        merged,
        head_ref: name.into(),
        head_sha: "a".repeat(40),
        base_ref: "main".into(),
        base_sha: "b".repeat(40),
        head_repository_id: Some(43),
        base_repository_id: Some(43),
        updated_at: observed(),
    };
    let steps = [
        (pull(5, false, true), "merged", 5),
        (pull(6, false, false), "closed", 6),
        (pull(4, true, false), "open", 4),
    ];
    for (pull, state, number) in steps {
        store(&fixture, &mut |queries| {
            queries.save_github_pull_request(&pull)
        });
        let read = fixture
            .response(get(Some(Reader::Reviewer), &path), 200)
            .await;
        let url = format!("https://github.com/mokly-ai/mokly/pull/{number}");
        assert_eq!(
            (&read["onGitHub"], &read["pullRequest"]),
            (
                &json!(true),
                &json!({"number": number, "state": state, "url": url})
            ),
            "{state}"
        );
    }
    store(&fixture, &mut |queries| {
        queries.save_github_branch(&tip(None, 2))?;
        let mut renamed = queries.github_repository(REPOSITORY)?.unwrap();
        renamed.full_name = "mokly-ai/renamed".into();
        queries.save_github_repository(&renamed)
    });
    let read = fixture
        .response(get(Some(Reader::Reviewer), &path), 200)
        .await;
    assert_eq!(
        (&read["onGitHub"], &read["pullRequest"]["url"]),
        (
            &json!(false),
            &json!("https://github.com/mokly-ai/renamed/pull/4")
        )
    );
}
