//! Agent branch, session and event notices through the Postgres relay.

#![allow(clippy::expect_used, clippy::panic, clippy::unwrap_used)]

use std::sync::Arc;

use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_sessions::{agent_branches, agent_sessions};
use mkc_domain::ids::ProjectId;
use mkc_live_interface::relay::LiveRelay;
use mkc_live_pg::relay::PostgresRelay;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionEventKind, SessionStart};
use mkc_store_interface::store::Callback;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use tokio::runtime::Builder;
use uuid::Uuid;

use super::notice_cases::{
    Case, RollbackSession, agent_branch_notice, agent_event_notice, agent_session_notice,
    assert_cases, collect_notices, record_case, record_title_cases, records, send_fence, time,
    user_row,
};
use super::sandbox_notice_cases::record_sandbox_cases;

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
        let reader = user_row(&actor);
        let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
        let mut cases = Vec::<Case>::new();
        let message = SessionEventKind::Message {
            actor: actor.clone(),
            message_id: Uuid::now_v7(),
            body: "First request".into(),
        };
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.insert_user(&reader)?;
                queries.insert_organization(&organization)?;
                queries.insert_project(&project_row)?;
                queries.insert_agent_branch(&branch)?;
                queries.insert_agent_session(&session)?;
                queries.append_agent_session_event(session.id, time(1), &message)?;
                Ok(())
            }))
            .unwrap();
        record_case(
            &mut connection,
            project,
            "initial start and last_sequence exclusion",
            vec![
                agent_branch_notice(branch.id),
                agent_session_notice(session.id, 0),
                agent_event_notice(session.id, 1),
            ],
            &mut cases,
        );

        let stop = SessionEventKind::Stop {
            actor: actor.clone(),
        };
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.append_agent_session_event(session.id, time(2), &stop)?;
                Ok(())
            }))
            .unwrap();
        record_case(
            &mut connection,
            project,
            "stop event",
            vec![agent_event_notice(session.id, 2)],
            &mut cases,
        );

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
        record_case(
            &mut connection,
            project,
            "rolled-back session",
            vec![],
            &mut cases,
        );

        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::runner_id.eq(Some(vec![1_u8, 2, 3])))
            .execute(&mut connection)
            .unwrap();
        record_case(&mut connection, project, "runner_id", vec![], &mut cases);

        store
            .transaction(&mut Callback(&mut |queries| {
                queries.hide_agent_session_tab(reader.id, session.id, time(3))
            }))
            .unwrap();
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.show_agent_session_tab(reader.id, session.id)
            }))
            .unwrap();
        record_case(
            &mut connection,
            project,
            "hide and show",
            vec![],
            &mut cases,
        );

        record_title_cases(
            store.as_ref(),
            &mut connection,
            project,
            session.id,
            &mut cases,
        );

        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::start_branch.eq("release"))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "start_branch",
            vec![agent_branch_notice(branch.id)],
            &mut cases,
        );

        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::name.eq("starter/rome-5m3n"))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "name",
            vec![agent_branch_notice(branch.id)],
            &mut cases,
        );

        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::creator_id.eq(Uuid::now_v7()))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "creator_id",
            vec![agent_branch_notice(branch.id)],
            &mut cases,
        );

        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::creator_name.eq("Branch Creator"))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "creator_name",
            vec![agent_branch_notice(branch.id)],
            &mut cases,
        );

        diesel::update(agent_branches::table.find(branch.id))
            .set(agent_branches::created_at.eq(time(4)))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "branch created_at",
            vec![agent_branch_notice(branch.id)],
            &mut cases,
        );

        let second_branch = AgentBranch {
            id: Uuid::now_v7(),
            project_id: project,
            name: "starter/porto-9x8z".into(),
            start_branch: "release".into(),
            creator: actor.clone(),
            created_at: time(5),
        };
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.insert_agent_branch(&second_branch)?;
                Ok(())
            }))
            .unwrap();
        record_case(
            &mut connection,
            project,
            "second branch setup",
            vec![agent_branch_notice(second_branch.id)],
            &mut cases,
        );

        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::starter_id.eq(Uuid::now_v7()))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "starter_id",
            vec![agent_session_notice(session.id, 2)],
            &mut cases,
        );

        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::starter_name.eq("New Starter"))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "starter_name",
            vec![agent_session_notice(session.id, 2)],
            &mut cases,
        );

        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::created_at.eq(time(6)))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "session created_at",
            vec![agent_session_notice(session.id, 2)],
            &mut cases,
        );

        diesel::update(agent_sessions::table.find(session.id))
            .set(agent_sessions::agent_branch_id.eq(second_branch.id))
            .execute(&mut connection)
            .unwrap();
        record_case(
            &mut connection,
            project,
            "agent_branch_id",
            vec![agent_session_notice(session.id, 2)],
            &mut cases,
        );

        record_sandbox_cases(
            store.as_ref(),
            &mut connection,
            project,
            (second_branch.id, session.id),
            &mut cases,
        );

        send_fence(&mut connection, project, fence);
        let actual = collector.await.unwrap().unwrap();
        assert_cases(&actual, &cases);
    });
}
