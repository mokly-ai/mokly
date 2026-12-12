//! Fixtures and assertions for the agent branch notices of GitHub ref writes.

#![allow(clippy::expect_used, clippy::panic, clippy::unwrap_used)]

use diesel::prelude::*;
use mkc_domain::ids::{InstallationId, OrganizationId, ProjectId, RepositoryId};
use mkc_domain::values::{Plan, Visibility};
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::InboundEvent;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor};
use mkc_store_interface::error;
use mkc_store_interface::github_installation::Installation;
use mkc_store_interface::github_refs::{Branch, PullRequest};
use mkc_store_interface::github_repository::Repository;
use mkc_store_interface::github_state::AccountKind;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Decision, Queries, Store, Transaction};
use tokio::sync::broadcast;
use uuid::Uuid;

use super::notice_cases::{agent_branch_notice, send_control, time};

/// The name of the agent branches A, C and D.
pub(super) const SHARED: &str = "starter/lisbon-7k2q";
/// The name of the agent branch B.
pub(super) const SECOND: &str = "starter/porto-9x8z";
/// The repository that `linked` and `second` link, GitHub repository 43.
pub(super) const LINKED: RepositoryId = RepositoryId(Uuid::from_u128(902));
/// A repository that no project links, GitHub repository 44.
pub(super) const UNLINKED: RepositoryId = RepositoryId(Uuid::from_u128(903));

/// The three projects and the four agent branches of the test.
pub(super) struct Records {
    /// The project of A and B, linked to `LINKED`.
    pub(super) linked: ProjectId,
    /// The project of C, also linked to `LINKED`.
    pub(super) second: ProjectId,
    /// The project of D, with no linked repository.
    pub(super) unlinked: ProjectId,
    /// `SHARED` in `linked`, `SECOND` in `linked`, `SHARED` in `second` and
    /// `SHARED` in `unlinked`.
    pub(super) branches: [AgentBranch; 4],
}

impl Records {
    pub(super) fn new() -> Self {
        let linked = ProjectId(Uuid::now_v7());
        let second = ProjectId(Uuid::now_v7());
        let unlinked = ProjectId(Uuid::now_v7());
        let branch = |project, name: &str| AgentBranch {
            id: Uuid::now_v7(),
            project_id: project,
            name: name.into(),
            start_branch: "main".into(),
            creator: SessionActor {
                id: Uuid::now_v7().into(),
                name: "Starter".into(),
            },
            created_at: time(0),
        };
        Self {
            linked,
            second,
            unlinked,
            branches: [
                branch(linked, SHARED),
                branch(linked, SECOND),
                branch(second, SHARED),
                branch(unlinked, SHARED),
            ],
        }
    }

    pub(super) fn projects(&self) -> [ProjectId; 3] {
        [self.linked, self.second, self.unlinked]
    }

    /// The notice of branch `index`, in its project.
    pub(super) fn notice(&self, index: usize) -> (ProjectId, Notice) {
        let branch = &self.branches[index];
        (branch.project_id, agent_branch_notice(branch.id))
    }

    pub(super) fn seed(&self, queries: &mut dyn Queries) -> error::Result<()> {
        let workspace = OrganizationId(Uuid::now_v7());
        queries.insert_organization(&Organization {
            id: workspace,
            name: "GitHub notices".into(),
            slug: format!("n-{}", workspace.0.simple()).parse().unwrap(),
            version: 1,
            created_at: time(0),
            plan: Plan::Free,
        })?;
        for project in self.projects() {
            queries.insert_project(&Project {
                id: project,
                organization_id: workspace,
                name: "Notices".into(),
                slug: format!("p-{}", project.0.simple()).parse().unwrap(),
                repository: "mokly-ai/mokly".into(),
                config_path: format!("{}.json", project.0.simple()),
                visibility: Visibility::Public,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            })?;
        }
        let installation = InstallationId(Uuid::from_u128(901));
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
        for (id, github_id) in [(LINKED, 43), (UNLINKED, 44)] {
            queries.save_github_repository(&Repository {
                id,
                installation_id: installation,
                github_id,
                full_name: format!("mokly-ai/repository-{github_id}"),
                default_branch: "main".into(),
                private: false,
                active: true,
            })?;
        }
        queries.link_github_project(self.linked, LINKED)?;
        queries.link_github_project(self.second, LINKED)?;
        for branch in &self.branches {
            queries.insert_agent_branch(branch)?;
        }
        Ok(())
    }
}

/// A tip of `name` in `repository`, with a commit of `head` or a deletion.
pub(super) fn tip(repository: RepositoryId, name: &str, head: Option<&str>, at: i64) -> Branch {
    Branch {
        repository_id: repository,
        name: name.into(),
        head_sha: head.map(|head| head.repeat(40)),
        updated_at: time(at),
        committed_at: None,
    }
}

/// Pull request 7 of `repository` from `SHARED` into `main`, observed at `at`.
pub(super) fn pull(repository: RepositoryId, at: i64) -> PullRequest {
    PullRequest {
        repository_id: repository,
        number: 7,
        title: "Catalogue".into(),
        author: None,
        open: true,
        merged: false,
        head_ref: SHARED.into(),
        head_sha: "a".repeat(40),
        base_ref: "main".into(),
        base_sha: "b".repeat(40),
        head_repository_id: Some(43),
        base_repository_id: Some(43),
        updated_at: time(at),
    }
}

/// One write in its own transaction, which ends with the decision.
struct Write<'a>(
    Decision,
    &'a mut dyn FnMut(&mut dyn Queries) -> error::Result<()>,
);

impl Transaction for Write<'_> {
    fn run(&mut self, queries: &mut dyn Queries) -> error::Result<Decision> {
        (self.1)(queries)?;
        Ok(self.0)
    }
}

/// Commit one write, or roll it back.
pub(super) fn write(
    store: &dyn Store,
    decision: Decision,
    write: &mut dyn FnMut(&mut dyn Queries) -> error::Result<()>,
) {
    store.transaction(&mut Write(decision, write)).unwrap();
}

/// The notices that one case expects, after its marker.
pub(super) struct Case {
    name: &'static str,
    marker: Uuid,
    expected: Vec<(ProjectId, Notice)>,
}

/// Send the marker of a case on `project` after its writes.
pub(super) fn record(
    connection: &mut PgConnection,
    project: ProjectId,
    name: &'static str,
    expected: Vec<(ProjectId, Notice)>,
    cases: &mut Vec<Case>,
) {
    let marker = Uuid::now_v7();
    send_control(connection, project, "test-case", marker, cases.len() as i64);
    cases.push(Case {
        name,
        marker,
        expected,
    });
}

/// Collect the notices of `projects` until the fence arrives.
pub(super) async fn collect(
    mut inbound: broadcast::Receiver<InboundEvent>,
    projects: [ProjectId; 3],
    fence: Uuid,
) -> Result<Vec<(ProjectId, Notice)>, String> {
    let mut notices = Vec::new();
    loop {
        match inbound.recv().await {
            Ok(InboundEvent::Notice(event)) if projects.contains(&event.project) => {
                if event.notice.id == fence {
                    return Ok(notices);
                }
                notices.push((event.project, event.notice));
            }
            Ok(InboundEvent::Gap) => return Err("notice collector received a relay gap".into()),
            Ok(_) => {}
            Err(error) => return Err(format!("notice collector stopped: {error}")),
        }
    }
}

/// Compare each case's notices in any order, because one write can notify
/// several branches in the order of the trigger's join.
pub(super) fn assert_cases(actual: &[(ProjectId, Notice)], cases: &[Case]) {
    let mut offset = 0;
    for case in cases {
        let Some(marker) = actual[offset..]
            .iter()
            .position(|(_, notice)| notice.kind == "test-case" && notice.id == case.marker)
        else {
            panic!("notice marker missing for {}", case.name);
        };
        let mut notices = actual[offset..offset + marker].to_vec();
        let mut expected = case.expected.clone();
        notices.sort_by_key(|(project, notice)| (project.0, notice.id));
        expected.sort_by_key(|(project, notice)| (project.0, notice.id));
        assert_eq!(notices, expected, "notice case {}", case.name);
        offset += marker + 1;
    }
    assert_eq!(&actual[offset..], &[], "notices after the final case");
}
