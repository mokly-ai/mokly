//! The order, row facts, access and query inputs of the project branch list.

use chrono::{DateTime, TimeDelta, Utc};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_refs::{Branch, PullRequest};
use mkc_store_interface::store::Queries;
use serde_json::json;
use uuid::Uuid;

use super::fixture_records::{now, seed_sandbox};
use super::seed::{REPOSITORY, repository};
use super::support::{Fixture, OTHER, PROJECT, Reader, branch, branches, get};
use super::turn_stop_support::write;

const NEWEST: Uuid = Uuid::from_u128(901);
const PAUSED: Uuid = Uuid::from_u128(903);
const LOST: Uuid = Uuid::from_u128(902);
const OTHER_BRANCH: Uuid = Uuid::from_u128(904);

fn seed_branch(
    queries: &mut dyn Queries,
    project: ProjectId,
    id: Uuid,
    name: &str,
    created_at: DateTime<Utc>,
) -> Result<()> {
    assert!(queries.insert_agent_branch(&AgentBranch {
        id,
        project_id: project,
        name: name.into(),
        start_branch: "main".into(),
        creator: SessionActor {
            id: Reader::Member.id(),
            name: Reader::Member.name().into(),
        },
        created_at,
    })?);
    Ok(())
}

fn seed_branch_sandbox(
    queries: &mut dyn Queries,
    branch: Uuid,
    session: Uuid,
    at: DateTime<Utc>,
) -> Result<()> {
    queries.insert_agent_session(&SessionStart {
        id: session,
        project_id: PROJECT,
        agent_branch_id: branch,
        agent: SessionAgent::Claude,
        starter: SessionActor {
            id: Reader::Member.id(),
            name: Reader::Member.name().into(),
        },
        created_at: at,
    })?;
    seed_sandbox(queries, branch, session, at)
}

fn observe_paused_branch(queries: &mut dyn Queries) -> Result<()> {
    let name = "paused-work";
    let head = "a".repeat(40);
    let github_id = repository().github_id;
    queries.save_github_branch(&Branch {
        repository_id: REPOSITORY,
        name: name.into(),
        head_sha: Some(head.clone()),
        updated_at: now(),
        committed_at: None,
    })?;
    queries.save_github_pull_request(&PullRequest {
        repository_id: REPOSITORY,
        number: 7,
        title: "Paused work".into(),
        author: None,
        open: true,
        merged: false,
        head_ref: name.into(),
        head_sha: head,
        base_ref: "main".into(),
        base_sha: "b".repeat(40),
        head_repository_id: Some(github_id),
        base_repository_id: Some(github_id),
        updated_at: now(),
    })
}

#[tokio::test]
async fn branch_pages_use_the_full_newest_key_and_match_single_branch_reads() {
    let Some(fixture) = Fixture::with_agent_logins(Vec::new(), false) else {
        return;
    };
    let paused_sandbox = Uuid::from_u128(905);
    let lost_sandbox = Uuid::from_u128(906);
    let earlier = now() - TimeDelta::minutes(1);
    write(&fixture, |queries| {
        seed_branch(queries, PROJECT, NEWEST, "newest-work", now())?;
        seed_branch(queries, PROJECT, LOST, "lost-work", earlier)?;
        seed_branch(queries, PROJECT, PAUSED, "paused-work", earlier)?;
        seed_branch(queries, OTHER, OTHER_BRANCH, "other-work", now())?;
        seed_branch_sandbox(queries, LOST, lost_sandbox, earlier)?;
        seed_branch_sandbox(queries, PAUSED, paused_sandbox, earlier)?;
        assert!(queries.set_agent_branch_commits(PAUSED, paused_sandbox, 7)?);
        observe_paused_branch(queries)
    });
    fixture.finish_sandbox_starts();
    fixture.pause_sandbox(PAUSED);
    fixture.lose_sandbox(LOST);

    let reader = Some(Reader::Member);
    let mut expected = Vec::new();
    for id in [NEWEST, PAUSED, LOST] {
        expected.push(
            fixture
                .response(get(reader, &branch(PROJECT, &json!(id))), 200)
                .await,
        );
    }
    assert_eq!(expected[1]["sandbox"]["state"], "paused");
    assert_eq!(expected[1]["commits"], 7);
    assert_eq!(expected[1]["onGitHub"], true);
    assert_eq!(expected[1]["pullRequest"]["number"], 7);
    assert_eq!(expected[2]["sandbox"]["state"], "lost");
    assert_eq!(expected[2]["commits"], 0);

    let list = branches(PROJECT);
    let full = fixture.response(get(reader, &list), 200).await;
    assert_eq!(full, json!({"items": expected, "nextCursor": null}));
    let first = fixture
        .response(get(reader, &format!("{list}?limit=2")), 200)
        .await;
    assert_eq!(first["items"], json!(expected[..2]));
    let cursor = first["nextCursor"].as_str().unwrap();
    let second = fixture
        .response(get(reader, &format!("{list}?limit=2&cursor={cursor}")), 200)
        .await;
    assert_eq!(second, json!({"items": expected[2..], "nextCursor": null}));
}

#[tokio::test]
async fn reviewers_can_list_branches_without_sandbox_settings() {
    let Some(fixture) = Fixture::without_branch_sandboxes() else {
        return;
    };
    write(&fixture, |queries| {
        seed_branch(queries, PROJECT, NEWEST, "review-work", now())
    });
    let list = branches(PROJECT);
    for reader in [Reader::Reviewer, Reader::DirectReviewer] {
        let response = fixture.response(get(Some(reader), &list), 200).await;
        assert_eq!(
            response["items"][0]["id"],
            json!(NEWEST),
            "{}",
            reader.name()
        );
    }
    for (reader, path) in [
        (None, list.clone()),
        (Some(Reader::Outsider), list),
        (Some(Reader::DirectReviewer), branches(OTHER)),
    ] {
        let response = fixture.response(get(reader, &path), 404).await;
        assert_eq!(response["error"]["reason"], "not-found", "{path}");
    }
}

#[tokio::test]
async fn branch_list_refuses_cursors_from_other_projects_and_invalid_queries() {
    let Some(fixture) = Fixture::with_agent_logins(Vec::new(), false) else {
        return;
    };
    write(&fixture, |queries| {
        seed_branch(queries, OTHER, OTHER_BRANCH, "other-work", now())?;
        seed_branch(
            queries,
            OTHER,
            NEWEST,
            "earlier-work",
            now() - TimeDelta::minutes(1),
        )
    });
    let reader = Some(Reader::Owner);
    let other = fixture
        .response(get(reader, &format!("{}?limit=1", branches(OTHER))), 200)
        .await;
    let cursor = other["nextCursor"].as_str().unwrap();
    for query in [
        format!("cursor={cursor}"),
        "cursor=not-a-cursor".into(),
        "limit=0".into(),
        "limit=101".into(),
        "unexpected=1".into(),
    ] {
        let path = format!("{}?{query}", branches(PROJECT));
        let (status, response) = fixture.exchange(get(reader, &path)).await;
        assert_eq!(status, 400, "{query}: {response}");
        assert_eq!(response["error"]["reason"], "validation-failed", "{query}");
    }
}
