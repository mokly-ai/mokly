//! Agent branch, session and event notices through the Postgres relay.

#![allow(clippy::expect_used, clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::sql_query;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_sessions::{agent_branches, agent_sessions};
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_live_interface::messages::Notice;
use mkc_live_interface::relay::{InboundEvent, LiveRelay};
use mkc_live_pg::relay::PostgresRelay;
use mkc_store_interface::agent_sessions::{
    AgentBranch, SessionActor, SessionEventKind, SessionStart,
};
use mkc_store_interface::error::Result as StoreResult;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Decision, Queries, Transaction};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::runtime::Builder;
use tokio::sync::broadcast;
use uuid::Uuid;

#[test]
fn committed_agent_writes_send_live_notices_and_rollback_sends_none() {
    let runtime = Builder::new_multi_thread()
        .worker_threads(2)
        .enable_all()
        .build()
        .unwrap();
    runtime.block_on(async {
        let Some(schema) = ScratchSchema::create("agent_notices") else {
            return;
        };
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let relay = PostgresRelay::start(schema.scoped_url());
        relay.readiness().wait_for(|ready| *ready).await.unwrap();
        let inbound = relay.subscribe();
        let project = ProjectId(Uuid::now_v7());
        let fence = Uuid::now_v7();
        let collector = tokio::spawn(collect_notices(inbound, project, fence));
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let (organization, project_row, branch, session, actor) = records(project);
        let message = SessionEventKind::Message {
            actor: actor.clone(),
            message_id: Uuid::now_v7(),
            body: "First request".into(),
        };
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.insert_organization(&organization)?;
                queries.insert_project(&project_row)?;
                queries.insert_agent_branch(&branch)?;
                queries.insert_agent_session(&session)?;
                queries.append_agent_session_event(session.id, time(1), &message)?;
                Ok(())
            }))
            .unwrap();

        let stop = SessionEventKind::Stop {
            actor: actor.clone(),
        };
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.append_agent_session_event(session.id, time(2), &stop)?;
                Ok(())
            }))
            .unwrap();

        let rolled_back_session = SessionStart {
            id: Uuid::now_v7(),
            ..session.clone()
        };
        let rolled_back_message = SessionEventKind::Message {
            actor: actor.clone(),
            message_id: Uuid::now_v7(),
            body: "Rolled back".into(),
        };
        let mut rollback = RollbackSession {
            session: rolled_back_session,
            event: rolled_back_message,
        };
        store.transaction(&mut rollback).unwrap();

        let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::runner_id.eq(Some(vec![1_u8, 2, 3])))
            .execute(&mut connection)
            .unwrap();
        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::title.eq(Some("Named session".to_owned())))
            .execute(&mut connection)
            .unwrap();
        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::start_branch.eq("release"))
            .execute(&mut connection)
            .unwrap();
        send_fence(&mut connection, project, fence);

        let actual = collector.await.unwrap().unwrap();
        assert_eq!(
            actual,
            vec![
                Notice {
                    kind: "agent-branch".into(),
                    id: branch.id,
                    sequence: 0,
                },
                Notice {
                    kind: "agent-session".into(),
                    id: session.id,
                    sequence: 0,
                },
                Notice {
                    kind: "agent-event".into(),
                    id: session.id,
                    sequence: 1,
                },
                Notice {
                    kind: "agent-event".into(),
                    id: session.id,
                    sequence: 2,
                },
                Notice {
                    kind: "agent-session".into(),
                    id: session.id,
                    sequence: 2,
                },
                Notice {
                    kind: "agent-branch".into(),
                    id: branch.id,
                    sequence: 0,
                },
            ]
        );
    });
}

async fn collect_notices(
    mut inbound: broadcast::Receiver<InboundEvent>,
    project: ProjectId,
    fence: Uuid,
) -> std::result::Result<Vec<Notice>, String> {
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

struct RollbackSession {
    session: SessionStart,
    event: SessionEventKind,
}

impl Transaction for RollbackSession {
    fn run(&mut self, queries: &mut dyn Queries) -> StoreResult<Decision> {
        queries.insert_agent_session(&self.session)?;
        queries.append_agent_session_event(self.session.id, time(3), &self.event)?;
        Ok(Decision::Rollback)
    }
}

fn records(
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

fn send_fence(connection: &mut PgConnection, project: ProjectId, fence: Uuid) {
    connection
        .transaction::<_, diesel::result::Error, _>(|connection| {
            sql_query("SELECT mkc_live_notice($1, $2, $3, $4)")
                .bind::<diesel::sql_types::Uuid, _>(project.0)
                .bind::<diesel::sql_types::Text, _>("test-fence")
                .bind::<diesel::sql_types::Uuid, _>(fence)
                .bind::<diesel::sql_types::BigInt, _>(0_i64)
                .execute(connection)?;
            Ok(())
        })
        .unwrap();
}

fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}
