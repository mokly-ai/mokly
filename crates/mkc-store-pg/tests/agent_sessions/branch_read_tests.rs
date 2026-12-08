//! The GitHub facts of an agent branch's read, over Postgres.

#![allow(clippy::expect_used, clippy::unwrap_used)]

use mkc_domain::ids::{InstallationId, ProjectId, RepositoryId};
use mkc_store_interface::agent_sessions::{AgentBranch, BranchPullRequest, SessionActor};
use mkc_store_interface::error::Result;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_refs::{Branch, PullRequest};
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::support::{run, time};

const NAME: &str = "starter/lisbon-7k2q";
const LINKED: RepositoryId = RepositoryId(Uuid::from_u128(202));
const UNLINKED: RepositoryId = RepositoryId(Uuid::from_u128(203));

/// Link `project` to `LINKED`, GitHub repository 43, beside `UNLINKED`, 44.
fn link(queries: &mut dyn Queries, project: ProjectId) -> Result<()> {
    let workspace = queries.project(project)?.unwrap().organization_id;
    let installation = InstallationId(Uuid::from_u128(201));
    queries.save_github_installation(&Installation {
        id: installation,
        github_id: 41,
        app_id: 1,
        organization_id: Some(workspace),
        account_id: 42,
        account_name: "mokly-ai".into(),
        account_kind: AccountKind::Organization,
        manage_url: "https://github.com/settings/installations/41".into(),
        active: true,
        connected: true,
        updated_at: time(0),
    })?;
    for (id, github_id, full_name) in [
        (LINKED, 43, "mokly-ai/mokly"),
        (UNLINKED, 44, "mokly-ai/fork"),
    ] {
        queries.save_github_repository(&Repository {
            id,
            installation_id: installation,
            github_id,
            full_name: full_name.into(),
            default_branch: "main".into(),
            private: false,
            active: true,
        })?;
    }
    queries.link_github_project(project, LINKED)
}

fn tip(repository: RepositoryId, head: Option<&str>, at: i64) -> Branch {
    Branch {
        repository_id: repository,
        name: NAME.into(),
        head_sha: head.map(|sha| sha.repeat(40)),
        updated_at: time(at),
        committed_at: None,
    }
}

/// An open pull request from `NAME` into `base`, within repository 43.
fn pull(number: i64, base: &str) -> PullRequest {
    PullRequest {
        repository_id: LINKED,
        number,
        title: "Catalogue".into(),
        author: None,
        open: true,
        merged: false,
        head_ref: NAME.into(),
        head_sha: "a".repeat(40),
        base_ref: base.into(),
        base_sha: "b".repeat(40),
        head_repository_id: Some(43),
        base_repository_id: Some(43),
        updated_at: time(10),
    }
}

fn chosen(number: i64, open: bool, merged: bool) -> Option<BranchPullRequest> {
    Some(BranchPullRequest {
        number,
        open,
        merged,
        repository: "mokly-ai/mokly".into(),
    })
}

#[test]
fn the_branch_read_shows_the_newest_tip_and_the_chosen_pull_request() {
    run(&mut |queries, fixture| {
        link(queries, fixture.project)?;
        let mut branch = AgentBranch {
            id: Uuid::from_u128(2),
            project_id: fixture.project,
            name: NAME.into(),
            start_branch: "main".into(),
            creator: SessionActor {
                id: Uuid::from_u128(1).into(),
                name: "Starter".into(),
            },
            created_at: time(0),
        };
        queries.insert_agent_branch(&branch)?;
        let unlinked = branch.id;
        branch.id = Uuid::from_u128(3);
        branch.project_id = fixture.other;
        queries.insert_agent_branch(&branch)?;
        let other = branch.id;
        branch.id = unlinked;
        let read = |queries: &mut dyn Queries, project: ProjectId, id: Uuid| {
            let read = queries.agent_branch_read(project, id).unwrap().unwrap();
            (read.on_github, read.pull_request)
        };
        assert_eq!(read(queries, fixture.project, branch.id), (false, None));

        queries.save_github_branch(&tip(UNLINKED, Some("c"), 1))?;
        assert_eq!(read(queries, fixture.project, branch.id), (false, None));
        queries.save_github_branch(&tip(LINKED, Some("c"), 1))?;
        assert_eq!(read(queries, fixture.project, branch.id), (true, None));
        queries.save_github_branch(&tip(LINKED, None, 2))?;
        assert_eq!(read(queries, fixture.project, branch.id), (false, None));
        queries.save_github_branch(&tip(LINKED, Some("d"), 3))?;
        assert_eq!(read(queries, fixture.project, branch.id), (true, None));

        let steps = [
            (closed(pull(1, "main"), false), chosen(1, false, false)),
            (closed(pull(2, "release"), true), chosen(2, false, true)),
            (pull(3, "release"), chosen(3, true, false)),
            (closed(pull(20, "main"), true), chosen(3, true, false)),
            (
                fork(pull(9, "main"), Some(45), Some(43)),
                chosen(3, true, false),
            ),
            (
                fork(pull(8, "main"), Some(43), None),
                chosen(3, true, false),
            ),
            (other_head(pull(7, "main")), chosen(3, true, false)),
            (other_repository(pull(6, "main")), chosen(3, true, false)),
            (pull(5, "develop"), chosen(5, true, false)),
            (pull(4, "main"), chosen(4, true, false)),
        ];
        for (index, (pull, expected)) in steps.into_iter().enumerate() {
            queries.save_github_pull_request(&pull)?;
            assert_eq!(
                read(queries, fixture.project, branch.id),
                (true, expected),
                "step {index}"
            );
        }
        assert_eq!(read(queries, fixture.other, other), (false, None));
        assert!(
            queries
                .agent_branch_read(fixture.other, branch.id)?
                .is_none()
        );
        let mut renamed = queries.github_repository(LINKED)?.unwrap();
        renamed.full_name = "mokly-ai/renamed".into();
        queries.save_github_repository(&renamed)?;
        let read = queries
            .agent_branch_read(fixture.project, branch.id)?
            .unwrap();
        assert_eq!(read.pull_request.unwrap().repository, "mokly-ai/renamed");
        Ok(())
    });
}

fn closed(mut pull: PullRequest, merged: bool) -> PullRequest {
    pull.open = false;
    pull.merged = merged;
    pull
}

fn fork(mut pull: PullRequest, head: Option<i64>, base: Option<i64>) -> PullRequest {
    pull.head_repository_id = head;
    pull.base_repository_id = base;
    pull
}

fn other_head(mut pull: PullRequest) -> PullRequest {
    pull.head_ref = "starter/porto-9x8z".into();
    pull
}

fn other_repository(mut pull: PullRequest) -> PullRequest {
    pull.repository_id = UNLINKED;
    pull
}
