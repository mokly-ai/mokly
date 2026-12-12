//! Shared fixtures and assertions for the agent notice integration test.

#![allow(clippy::expect_used, clippy::panic, clippy::unwrap_used)]

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_query;
use mkc_db::schema::agent_sessions::agent_branches;
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::InboundEvent;
use mkc_store_interface::agent_sessions::{
    AgentBranch, SessionActor, SessionEventKind, SessionStart,
};
use mkc_store_interface::error;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Decision, Queries, Store, Transaction};
use mkc_store_interface::user::User;
use tokio::sync::broadcast;
use uuid::Uuid;

pub(super) struct Case {
    name: &'static str,
    marker: Uuid,
    expected: Vec<Notice>,
}

impl Case {
    fn new(name: &'static str, marker: Uuid, expected: Vec<Notice>) -> Self {
        Self {
            name,
            marker,
            expected,
        }
    }
}

pub(super) fn agent_branch_notice(id: Uuid) -> Notice {
    Notice {
        kind: "agent-branch".into(),
        id,
        sequence: 0,
    }
}

pub(super) fn record_commit_count_cases(
    connection: &mut PgConnection,
    branch: &AgentBranch,
    cases: &mut Vec<Case>,
) {
    for (label, expected) in [
        ("commit count changed", vec![agent_branch_notice(branch.id)]),
        ("same commit count", vec![]),
    ] {
        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::commits.eq(2))
            .execute(connection)
            .unwrap();
        record_case(connection, branch.project_id, label, expected, cases);
    }
}

pub(super) fn agent_session_notice(id: Uuid, sequence: i64) -> Notice {
    Notice {
        kind: "agent-session".into(),
        id,
        sequence,
    }
}

pub(super) fn agent_event_notice(id: Uuid, sequence: i64) -> Notice {
    Notice {
        kind: "agent-event".into(),
        id,
        sequence,
    }
}

pub(super) async fn collect_notices(
    mut inbound: broadcast::Receiver<InboundEvent>,
    project: ProjectId,
    fence: Uuid,
) -> Result<Vec<Notice>, String> {
    let mut notices = Vec::new();
    loop {
        match inbound.recv().await {
            Ok(InboundEvent::Notice(event)) if event.project == project => {
                if event.notice.id == fence {
                    return Ok(notices);
                }
                notices.push(event.notice);
            }
            Ok(InboundEvent::Gap) => return Err("notice collector received a relay gap".into()),
            Ok(_) => {}
            Err(broadcast::error::RecvError::Lagged(count)) => {
                return Err(format!("notice collector lagged by {count} events"));
            }
            Err(broadcast::error::RecvError::Closed) => {
                return Err("notice collector receiver closed".into());
            }
        }
    }
}

pub(super) struct RollbackSession {
    pub(super) session: SessionStart,
    pub(super) event: SessionEventKind,
}

impl Transaction for RollbackSession {
    fn run(&mut self, queries: &mut dyn Queries) -> error::Result<Decision> {
        queries.insert_agent_session(&self.session)?;
        queries.append_agent_session_event(self.session.id, time(3), &self.event)?;
        Ok(Decision::Rollback)
    }
}

pub(super) fn records(
    project: ProjectId,
) -> (
    Organization,
    Project,
    AgentBranch,
    SessionStart,
    SessionActor,
) {
    let workspace: OrganizationId = Uuid::now_v7().into();
    let actor = SessionActor {
        id: Uuid::now_v7().into(),
        name: "Starter".into(),
    };
    let organization = Organization {
        id: workspace,
        name: "Agent notices".into(),
        slug: "agent-notices".parse().unwrap(),
        version: 1,
        created_at: time(0),
        plan: Plan::Free,
    };
    let project_row = Project {
        id: project,
        organization_id: workspace,
        name: "Notices".into(),
        slug: "notices".parse().unwrap(),
        repository: "mokly-ai/mokly".into(),
        config_path: "mokly.config.json".into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    };
    let branch = AgentBranch {
        id: Uuid::now_v7(),
        project_id: project,
        name: "starter/lisbon-7k2q".into(),
        start_branch: "main".into(),
        creator: actor.clone(),
        created_at: time(0),
    };
    let session = SessionStart {
        id: Uuid::now_v7(),
        project_id: project,
        agent_branch_id: branch.id,
        agent: SessionAgent::Claude,
        starter: actor.clone(),
        created_at: time(0),
    };
    (organization, project_row, branch, session, actor)
}

/// The account of the actor, which a hidden tab row references.
pub(super) fn user_row(actor: &SessionActor) -> User {
    User {
        id: actor.id,
        email: "starter@example.com".into(),
        name: actor.name.clone(),
        created_at: time(0),
    }
}

pub(super) fn record_case(
    connection: &mut PgConnection,
    project: ProjectId,
    name: &'static str,
    expected: Vec<Notice>,
    cases: &mut Vec<Case>,
) {
    let marker = Uuid::now_v7();
    send_control(connection, project, "test-case", marker, cases.len() as i64);
    cases.push(Case::new(name, marker, expected));
}

/// Record the title job's writes: a claim sends no notice, the title write sends one, and a
/// second title write changes nothing.
pub(super) fn record_title_cases(
    store: &dyn Store,
    connection: &mut PgConnection,
    project: ProjectId,
    session: Uuid,
    cases: &mut Vec<Case>,
) {
    store
        .transaction(&mut Callback(&mut |queries| {
            let claimed = queries.claim_agent_session_title(time(3), time(4))?;
            assert_eq!(claimed, Some(session));
            Ok(())
        }))
        .unwrap();
    record_case(connection, project, "title claim", vec![], cases);
    for (name, title, written, expected) in [
        (
            "title",
            "Named session",
            true,
            vec![agent_session_notice(session, 2)],
        ),
        ("second title", "Renamed session", false, vec![]),
    ] {
        store
            .transaction(&mut Callback(&mut |queries| {
                let changed = queries.set_agent_session_title(session, title)?;
                assert_eq!(changed, written, "{name}");
                Ok(())
            }))
            .unwrap();
        record_case(connection, project, name, expected, cases);
    }
}

pub(super) fn send_fence(connection: &mut PgConnection, project: ProjectId, fence: Uuid) {
    send_control(connection, project, "test-fence", fence, 0);
}

pub(super) fn send_control(
    connection: &mut PgConnection,
    project: ProjectId,
    kind: &str,
    id: Uuid,
    sequence: i64,
) {
    connection
        .transaction::<_, diesel::result::Error, _>(|connection| {
            sql_query("SELECT mkc_live_notice($1, $2, $3, $4)")
                .bind::<diesel::sql_types::Uuid, _>(project.0)
                .bind::<diesel::sql_types::Text, _>(kind)
                .bind::<diesel::sql_types::Uuid, _>(id)
                .bind::<diesel::sql_types::BigInt, _>(sequence)
                .execute(connection)?;
            Ok(())
        })
        .unwrap();
}

pub(super) fn assert_cases(actual: &[Notice], cases: &[Case]) {
    let mut offset = 0;
    for case in cases {
        let Some(marker) = actual[offset..]
            .iter()
            .position(|notice| notice.kind == "test-case" && notice.id == case.marker)
        else {
            panic!("notice marker missing for {}", case.name);
        };
        assert_eq!(
            &actual[offset..offset + marker],
            case.expected.as_slice(),
            "notice case {}",
            case.name
        );
        offset += marker + 1;
    }
    assert_eq!(&actual[offset..], &[], "notices after final case");
}

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}
