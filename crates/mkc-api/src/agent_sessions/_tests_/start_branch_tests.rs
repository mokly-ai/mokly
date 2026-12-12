//! The Start from list of a new agent branch over Postgres.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::ProjectId;
use mkc_store_interface::github_refs::Branch;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use uuid::Uuid;

use super::seed::{REPOSITORY, repository, workspace_project};
use super::support::{Fixture, PROJECT, Reader, get};

const UNLINKED: ProjectId = ProjectId(Uuid::from_u128(103));

fn observed() -> DateTime<Utc> {
    "2026-12-01T09:00:00Z".parse().unwrap()
}

/// One observed branch: its name, whether it has a head, its observation
/// minutes after `observed`, and its head commit's minutes after `observed`.
type Observed<'a> = (&'a str, bool, i64, Option<i64>);

/// Give the repository that `PROJECT` links the default branch `default`, and
/// record each branch.
fn observe(fixture: &Fixture, default: &str, branches: &[Observed]) {
    let mut seed = |queries: &mut dyn Queries| {
        queries.save_github_repository(&Repository {
            default_branch: default.into(),
            ..repository()
        })?;
        for (name, head, seen, committed) in branches {
            queries.save_github_branch(&Branch {
                repository_id: REPOSITORY,
                name: (*name).into(),
                head_sha: head.then(|| "a".repeat(40)),
                updated_at: observed() + TimeDelta::minutes(*seen),
                committed_at: committed.map(|minutes| observed() + TimeDelta::minutes(minutes)),
            })?;
        }
        Ok(())
    };
    fixture.store.transaction(&mut Callback(&mut seed)).unwrap();
}

fn path(project: ProjectId, query: &str) -> String {
    format!("/v1/projects/{}/start-branches{query}", project.0)
}

fn names(page: &Value) -> Vec<&str> {
    page["items"]
        .as_array()
        .unwrap()
        .iter()
        .map(|item| item["name"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn the_default_branch_comes_first_then_the_newest_commits_then_the_undated() {
    let Some(fixture) = Fixture::with_agent_logins(Vec::new(), false) else {
        return;
    };
    // `old` was observed last, as by a build request on an unchanged branch,
    // but its head commit is the oldest.
    let branches = [
        ("old", true, 50, Some(10)),
        ("feature/b", true, 20, Some(30)),
        ("feature/a", true, 20, Some(30)),
        ("undated", true, 40, None),
        ("deleted", false, 40, None),
    ];
    observe(&fixture, "main", &branches);
    fixture
        .store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_project(&workspace_project(UNLINKED, "unlinked"))
        }))
        .unwrap();

    let page = fixture
        .response(get(Some(Reader::Member), &path(PROJECT, "")), 200)
        .await;

    assert_eq!(
        page,
        json!({"items": [
            {"name": "main", "default": true, "committedAt": null},
            {"name": "feature/a", "default": false, "committedAt": "2026-12-01T09:30:00Z"},
            {"name": "feature/b", "default": false, "committedAt": "2026-12-01T09:30:00Z"},
            {"name": "old", "default": false, "committedAt": "2026-12-01T09:10:00Z"},
            {"name": "undated", "default": false, "committedAt": null},
        ], "nextCursor": null})
    );
    let unlinked = fixture
        .response(get(Some(Reader::Member), &path(UNLINKED, "")), 200)
        .await;
    assert_eq!(unlinked, json!({"items": [], "nextCursor": null}));
    let outsider = fixture
        .response(get(Some(Reader::Outsider), &path(PROJECT, "")), 404)
        .await;
    assert_eq!(outsider["error"]["reason"], "not-found");
}

#[tokio::test]
async fn pages_follow_the_order_and_a_search_keeps_the_names_that_contain_its_text() {
    let Some(fixture) = Fixture::with_agent_logins(Vec::new(), false) else {
        return;
    };
    let branches = [
        ("main", true, 30, Some(0)),
        ("Feature/Upper", true, 0, Some(20)),
        ("feature/lower", true, 0, Some(20)),
        ("50%_off", true, 0, Some(10)),
        ("release", true, 0, Some(5)),
        ("undated/b", true, 40, None),
        ("undated/a", true, 40, None),
    ];
    observe(&fixture, "main", &branches);
    let member = |query: &str| get(Some(Reader::Member), &path(PROJECT, query));

    let first = fixture.response(member("?limit=2"), 200).await;

    assert_eq!(
        first["items"][0],
        json!({"name": "main", "default": true, "committedAt": "2026-12-01T09:00:00Z"})
    );
    assert_eq!(names(&first), ["main", "Feature/Upper"]);
    let cursor = first["nextCursor"].as_str().unwrap();
    let second = fixture
        .response(member(&format!("?limit=2&cursor={cursor}")), 200)
        .await;
    assert_eq!(names(&second), ["feature/lower", "50%_off"]);
    let cursor = second["nextCursor"].as_str().unwrap();
    let third = fixture
        .response(member(&format!("?limit=2&cursor={cursor}")), 200)
        .await;
    assert_eq!(names(&third), ["release", "undated/a"]);
    let cursor = third["nextCursor"].as_str().unwrap();
    let fourth = fixture
        .response(member(&format!("?limit=2&cursor={cursor}")), 200)
        .await;
    assert_eq!(
        (names(&fourth), &fourth["nextCursor"]),
        (vec!["undated/b"], &Value::Null)
    );
    let default_only = fixture.response(member("?limit=1"), 200).await;
    assert_eq!(names(&default_only), ["main"]);
    let cursor = default_only["nextCursor"].as_str().unwrap();
    let after_default = fixture
        .response(member(&format!("?limit=1&cursor={cursor}")), 200)
        .await;
    assert_eq!(names(&after_default), ["Feature/Upper"]);

    let searched = fixture
        .response(member("?search=FEATURE&limit=1"), 200)
        .await;
    assert_eq!(names(&searched), ["Feature/Upper"]);
    let cursor = searched["nextCursor"].as_str().unwrap();
    let next = fixture
        .response(
            member(&format!("?search=FEATURE&limit=1&cursor={cursor}")),
            200,
        )
        .await;
    assert_eq!(
        (names(&next), &next["nextCursor"]),
        (vec!["feature/lower"], &Value::Null)
    );
    let other_search = fixture
        .response(member(&format!("?search=release&cursor={cursor}")), 400)
        .await;
    assert_eq!(other_search["error"]["reason"], "validation-failed");
    let pattern = fixture.response(member("?search=%25_"), 200).await;
    assert_eq!(names(&pattern), ["50%_off"]);
}
