//! Real Postgres agent branch identity, session pages, and log queries.

#![allow(clippy::expect_used, clippy::unwrap_used)]

use std::cell::Cell;

use diesel::connection::{Instrumentation, InstrumentationEvent, set_default_instrumentation};
use mkc_domain::values::{Plan, SessionAgent};
use mkc_store_interface::agent_sessions::{
    AgentBranch, SessionActor, SessionEventKind, SessionStart,
};
use uuid::Uuid;

#[path = "agent_sessions/support.rs"]
mod support;

#[path = "agent_sessions/notices.rs"]
mod notices;

#[path = "agent_sessions/activity_notice_cases.rs"]
mod activity_notice_cases;

#[path = "agent_sessions/notice_cases.rs"]
mod notice_cases;

#[path = "agent_sessions/branch_read_tests.rs"]
mod branch_read_tests;

#[path = "agent_sessions/start_branch_tests.rs"]
mod start_branch_tests;

#[path = "agent_sessions/branch_link_tests.rs"]
mod branch_link_tests;

#[path = "agent_sessions/github_notices.rs"]
mod github_notices;

#[path = "agent_sessions/github_notice_cases.rs"]
mod github_notice_cases;

#[path = "agent_sessions/titles.rs"]
mod titles;

#[path = "agent_sessions/sandbox_notice_cases.rs"]
mod sandbox_notice_cases;

use self::support::{run, time};

thread_local! {
    static LOCK_STATEMENTS: Cell<Option<usize>> = const { Cell::new(None) };
}

fn session_lock_instrumentation() -> Option<Box<dyn Instrumentation>> {
    Some(Box::new(|event: InstrumentationEvent<'_>| {
        if let InstrumentationEvent::StartQuery { .. } = event {
            LOCK_STATEMENTS.with(|statements| {
                if let Some(count) = statements.get() {
                    statements.set(Some(count + 1));
                }
            });
        }
    }))
}

#[test]
fn branches_are_project_scoped_and_sessions_page_by_branch_and_complete_key() {
    run(&mut |queries, fixture| {
        let workspace = queries.project(fixture.project)?.unwrap().organization_id;
        assert_eq!(
            queries.lock_agent_session_plan(workspace)?,
            Some(Plan::Free)
        );
        let starter = SessionActor {
            id: Uuid::from_u128(1).into(),
            name: "Starter".into(),
        };
        let mut branch = AgentBranch {
            id: Uuid::from_u128(2),
            project_id: fixture.project,
            name: "starter/lisbon-7k2q".into(),
            start_branch: "main".into(),
            creator: starter.clone(),
            created_at: time(0),
        };
        assert!(queries.insert_agent_branch(&branch)?);
        let read = queries.agent_branch(fixture.project, branch.id)?.unwrap();
        assert_eq!(read, branch);
        assert_eq!(queries.agent_branch(fixture.other, branch.id)?, None);
        let original = branch.id;
        branch.id = Uuid::from_u128(3);
        assert!(!queries.insert_agent_branch(&branch)?);
        branch.project_id = fixture.other;
        assert!(queries.insert_agent_branch(&branch)?);
        let mut session = SessionStart {
            id: Uuid::from_u128(11),
            project_id: fixture.project,
            agent_branch_id: original,
            agent: SessionAgent::Claude,
            starter: starter.clone(),
            created_at: time(1),
        };
        queries.insert_agent_session(&session)?;
        session.id = Uuid::from_u128(12);
        queries.insert_agent_session(&session)?;
        session.id = Uuid::from_u128(13);
        session.created_at = time(2);
        queries.insert_agent_session(&session)?;
        session.id = Uuid::from_u128(14);
        session.project_id = fixture.other;
        session.agent_branch_id = branch.id;
        queries.insert_agent_session(&session)?;
        let rows = queries.agent_sessions(fixture.project, &branch.name, None, 2)?;
        assert_eq!(
            rows.iter().map(|row| row.start.id).collect::<Vec<_>>(),
            vec![Uuid::from_u128(13), Uuid::from_u128(12)]
        );
        let row = &rows[0];
        assert_eq!(row.start.project_id, fixture.project);
        assert_eq!(row.start.agent_branch_id, original);
        assert_eq!(row.branch, "starter/lisbon-7k2q");
        assert_eq!(row.start.agent, SessionAgent::Claude);
        assert_eq!(row.start.starter, starter);
        assert_eq!(row.title, None);
        assert_eq!(row.last_sequence, 0);
        let next = queries.agent_sessions(fixture.project, &branch.name, Some(rows[1].key()), 2)?;
        assert_eq!(
            next.iter().map(|row| row.start.id).collect::<Vec<_>>(),
            vec![Uuid::from_u128(11)]
        );
        assert_eq!(
            queries
                .agent_sessions(fixture.project, "main", None, 10)?
                .len(),
            0
        );
        assert_eq!(
            queries
                .agent_sessions(fixture.project, "unknown", None, 10)?
                .len(),
            0
        );
        assert!(
            queries
                .agent_session(fixture.project, session.id)?
                .is_none()
        );
        assert!(!queries.lock_agent_session(fixture.project, session.id)?);
        Ok(())
    });
}

#[test]
fn locked_sessions_allocate_message_and_stop_sequences() {
    set_default_instrumentation(session_lock_instrumentation).unwrap();
    run(&mut |queries, fixture| {
        let actor = SessionActor {
            id: Uuid::from_u128(1).into(),
            name: "Starter".into(),
        };
        let branch = AgentBranch {
            id: Uuid::from_u128(2),
            project_id: fixture.project,
            name: "starter/lisbon-7k2q".into(),
            start_branch: "main".into(),
            creator: actor.clone(),
            created_at: time(0),
        };
        assert!(queries.insert_agent_branch(&branch)?);
        let id = Uuid::from_u128(3);
        queries.insert_agent_session(&SessionStart {
            id,
            project_id: fixture.project,
            agent_branch_id: branch.id,
            agent: SessionAgent::Claude,
            starter: actor.clone(),
            created_at: time(0),
        })?;
        LOCK_STATEMENTS.set(Some(0));
        let locked = queries.lock_agent_session(fixture.project, id)?;
        assert_eq!(
            LOCK_STATEMENTS.take(),
            Some(1),
            "the lock reads the row again"
        );
        assert!(locked);
        assert_eq!(
            queries
                .agent_session(fixture.project, id)?
                .unwrap()
                .last_sequence,
            0
        );
        assert_eq!(queries.waiting_agent_session_messages(id)?, []);
        let message = SessionEventKind::Message {
            actor: actor.clone(),
            message_id: Uuid::from_u128(4),
            body: " Change\0 ".into(),
            model: Default::default(),
            effort: Default::default(),
        };
        let event = queries.append_agent_session_event(id, time(1), &message)?;
        assert_eq!(event.sequence, 1);
        assert_eq!(event.created_at, time(1));
        assert_eq!(event.kind, message);
        assert_eq!(queries.waiting_agent_session_messages(id)?.len(), 1);
        assert_eq!(queries.drop_waiting_agent_session_messages(id, time(2))?, 1);
        let stop = SessionEventKind::Stop { actor };
        let stopped = queries.append_agent_session_event(id, time(2), &stop)?;
        assert_eq!(stopped.sequence, 2);
        assert_eq!(stopped.kind, stop);
        assert_eq!(queries.waiting_agent_session_messages(id)?, []);
        assert_eq!(
            queries.agent_session_events(id, 0, 10)?,
            vec![event, stopped]
        );
        assert_eq!(queries.agent_session_events(id, 2, 10)?, vec![]);
        assert_eq!(
            queries
                .agent_session(fixture.project, id)?
                .unwrap()
                .last_sequence,
            2
        );
        Ok(())
    });
}
