//! The Start from list of a new agent branch over Postgres.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::{InstallationId, ProjectId, RepositoryId};
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_refs::Branch;
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::store::{Callback, Queries};
use serde_json::{Value, json};
use uuid::Uuid;

use super::seed::WORKSPACE;
use super::support::{Fixture, OTHER, PROJECT, Reader, get};

const INSTALLATION: InstallationId = InstallationId(Uuid::from_u128(301));
const REPOSITORY: RepositoryId = RepositoryId(Uuid::from_u128(302));

fn observed() -> DateTime<Utc> {
    "2026-12-01T09:00:00Z".parse().unwrap()
}

/// Link `PROJECT` to a repository whose default branch is `default`, and
/// record each branch's name, whether it has a head, and its observation
/// minutes after `observed`.
fn link(fixture: &Fixture, default: &str, branches: &[(&str, bool, i64)]) {
    let mut seed = |queries: &mut dyn Queries| {
        queries.save_github_installation(&Installation {
            id: INSTALLATION,
            github_id: 41,
            app_id: 123,
            organization_id: Some(WORKSPACE),
            account_id: 42,
            account_name: "mokly-ai".into(),
            account_kind: AccountKind::Organization,
            manage_url: "https://github.com/organizations/mokly-ai/settings/installations/41"
                .into(),
            active: true,
            connected: true,
            updated_at: observed(),
        })?;
        queries.save_github_repository(&Repository {
            id: REPOSITORY,
            installation_id: INSTALLATION,
            github_id: 43,
            full_name: "mokly-ai/mokly".into(),
            default_branch: default.into(),
            private: false,
            active: true,
        })?;
        queries.link_github_project(PROJECT, REPOSITORY)?;
        for (name, head, minutes) in branches {
            queries.save_github_branch(&Branch {
                repository_id: REPOSITORY,
                name: (*name).into(),
                head_sha: head.then(|| "a".repeat(40)),
                updated_at: observed() + TimeDelta::minutes(*minutes),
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
async fn the_default_branch_comes_first_then_the_newest_branches_then_by_name() {
    let Some(fixture) = Fixture::with_agent_logins(Vec::new(), false) else {
        return;
    };
    let branches = [
        ("old", true, 10),
        ("feature/b", true, 30),
        ("feature/a", true, 30),
        ("deleted", false, 40),
    ];
    link(&fixture, "main", &branches);

    let page = fixture
        .response(get(Some(Reader::Member), &path(PROJECT, "")), 200)
        .await;

    assert_eq!(
        page,
        json!({"items": [
            {"name": "main", "default": true, "updatedAt": null},
            {"name": "feature/a", "default": false, "updatedAt": "2026-12-01T09:30:00Z"},
            {"name": "feature/b", "default": false, "updatedAt": "2026-12-01T09:30:00Z"},
            {"name": "old", "default": false, "updatedAt": "2026-12-01T09:10:00Z"},
        ], "nextCursor": null})
    );
    let unlinked = fixture
        .response(get(Some(Reader::Member), &path(OTHER, "")), 200)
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
        ("main", true, 0),
        ("Feature/Upper", true, 20),
        ("feature/lower", true, 20),
        ("50%_off", true, 10),
        ("release", true, 5),
    ];
    link(&fixture, "main", &branches);
    let member = |query: &str| get(Some(Reader::Member), &path(PROJECT, query));

    let first = fixture.response(member("?limit=2"), 200).await;

    assert_eq!(
        first["items"][0],
        json!({"name": "main", "default": true, "updatedAt": "2026-12-01T09:00:00Z"})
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
    assert_eq!(
        (names(&third), &third["nextCursor"]),
        (vec!["release"], &Value::Null)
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
