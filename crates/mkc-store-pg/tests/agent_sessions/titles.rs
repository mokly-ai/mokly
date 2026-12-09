//! The title claim, the read of the first message, and the write that fills only an empty title.

use std::sync::Arc;
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

use diesel::prelude::*;
use diesel::sql_types;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::ProjectId;
use mkc_domain::values::SessionAgent;
use mkc_store_interface::agent_sessions::{
    AgentBranch, SessionActor, SessionEventKind, SessionStart,
};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::{Callback, Queries};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

use super::support::{projects, run, time};

fn starter() -> SessionActor {
    SessionActor {
        id: Uuid::from_u128(1).into(),
        name: "Starter".into(),
    }
}

/// Insert one branch, and one session with no events for each ID and start second.
fn sessions(queries: &mut dyn Queries, project: ProjectId, starts: &[(u128, i64)]) -> Result<()> {
    let branch = AgentBranch {
        id: Uuid::from_u128(2),
        project_id: project,
        name: "starter/lisbon-7k2q".into(),
        start_branch: "main".into(),
        creator: starter(),
        created_at: time(0),
    };
    queries.insert_agent_branch(&branch)?;
    for &(id, second) in starts {
        queries.insert_agent_session(&SessionStart {
            id: Uuid::from_u128(id),
            project_id: project,
            agent_branch_id: branch.id,
            agent: SessionAgent::Claude,
            starter: starter(),
            created_at: time(second),
        })?;
    }
    Ok(())
}

fn title(queries: &mut dyn Queries, project: ProjectId, id: Uuid) -> Result<Option<String>> {
    Ok(queries.agent_session(project, id, time(0))?.unwrap().title)
}

#[test]
fn title_claims_take_the_oldest_untitled_session_whose_claim_ended() {
    run(&mut |queries, fixture| {
        let [titled, newest, second, oldest] = [21, 22, 23, 24].map(Uuid::from_u128);
        sessions(
            queries,
            fixture.project,
            &[(22, 3), (24, 1), (21, 0), (23, 2)],
        )?;
        assert!(queries.set_agent_session_title(titled, "Named session")?);
        assert_eq!(
            queries.claim_agent_session_title(time(10), time(130))?,
            Some(oldest)
        );
        assert_eq!(
            queries.claim_agent_session_title(time(11), time(131))?,
            Some(second)
        );
        assert_eq!(
            queries.claim_agent_session_title(time(12), time(132))?,
            Some(newest)
        );
        assert_eq!(
            queries.claim_agent_session_title(time(129), time(249))?,
            None
        );
        assert_eq!(
            queries.claim_agent_session_title(time(130), time(250))?,
            Some(oldest)
        );
        assert!(queries.set_agent_session_title(oldest, "Fix the login page")?);
        assert!(!queries.set_agent_session_title(oldest, "Another title")?);
        assert!(!queries.set_agent_session_title(titled, "Another title")?);
        assert_eq!(
            title(queries, fixture.project, oldest)?.as_deref(),
            Some("Fix the login page")
        );
        assert_eq!(
            title(queries, fixture.project, titled)?.as_deref(),
            Some("Named session")
        );
        for expected in [Some(second), Some(newest), None] {
            assert_eq!(
                queries.claim_agent_session_title(time(1000), time(1120))?,
                expected
            );
        }
        Ok(())
    });
}

#[test]
fn the_first_message_is_the_text_of_event_one() {
    run(&mut |queries, fixture| {
        let [started, empty] = [31, 32].map(Uuid::from_u128);
        sessions(queries, fixture.project, &[(31, 1), (32, 2)])?;
        let message = |id, body: &str| SessionEventKind::Message {
            actor: starter(),
            message_id: Uuid::from_u128(id),
            body: body.into(),
            model: Default::default(),
            effort: Default::default(),
        };
        for (second, kind) in [
            (2, message(41, "Fix the login page\nwith details")),
            (3, SessionEventKind::Stop { actor: starter() }),
            (4, message(42, "A later message")),
        ] {
            queries.append_agent_session_event(started, time(second), &kind)?;
        }
        assert_eq!(
            queries.agent_session_first_message(started)?.as_deref(),
            Some("Fix the login page\nwith details")
        );
        assert_eq!(queries.agent_session_first_message(empty)?, None);
        Ok(())
    });
}

#[test]
fn a_claim_skips_a_session_that_another_transaction_locked() {
    let Some(schema) = ScratchSchema::create("agent_session_title_claims") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    store
        .transaction(&mut Callback(&mut |queries| {
            let fixture = projects(queries)?;
            sessions(queries, fixture.project, &[(51, 1), (52, 2)])
        }))
        .unwrap();
    let [locked, free] = [51, 52].map(Uuid::from_u128);
    let mut holder = PgConnection::establish(schema.scoped_url()).unwrap();
    holder
        .transaction::<_, diesel::result::Error, _>(|holder| {
            diesel::sql_query("SELECT id FROM agent_sessions WHERE id = $1 FOR UPDATE")
                .bind::<sql_types::Uuid, _>(locked)
                .execute(holder)?;
            let (sender, receiver) = mpsc::channel();
            let claimer = store.clone();
            thread::spawn(move || {
                let mut claimed = None;
                let result = claimer.transaction(&mut Callback(&mut |queries| {
                    claimed = queries.claim_agent_session_title(time(10), time(130))?;
                    Ok(())
                }));
                sender.send(result.map(|()| claimed)).unwrap();
            });
            let claimed = receiver
                .recv_timeout(Duration::from_secs(10))
                .expect("a claim must not wait for a session that another transaction locked")
                .unwrap();
            assert_eq!(claimed, Some(free));
            Ok(())
        })
        .unwrap();
}
