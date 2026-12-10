//! Turn records of the model gateway against Postgres.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_turns::agent_turns;
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sandboxes::NewBranchSandbox;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::agent_turns::{AgentTurnPayer, NewAgentTurn};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

const SANDBOX: Uuid = Uuid::from_u128(25);
const SESSION: Uuid = Uuid::from_u128(2);
const REVOKED: Uuid = Uuid::from_u128(3);
const ENDED: Uuid = Uuid::from_u128(4);
const RUNNING: Uuid = Uuid::from_u128(5);
const MISSING: Uuid = Uuid::from_u128(99);
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(20));
const STARTER: UserId = UserId(Uuid::from_u128(23));

#[test]
fn turn_permits_require_the_live_row_and_matching_digest() {
    let Some((schema, store)) = seeded_store("agent_turns_store") else {
        return;
    };
    edit(store.as_ref(), |queries| {
        queries.insert_agent_turn(&turn(REVOKED, "digest-1"))?;
        queries.insert_agent_turn(&turn(ENDED, "digest-2"))
    });

    assert!(permits(store.as_ref(), REVOKED, "digest-1"), "running turn");
    assert!(!permits(store.as_ref(), REVOKED, "other"), "other digest");
    assert!(
        !permits(store.as_ref(), MISSING, "digest-1"),
        "unknown turn"
    );

    edit(store.as_ref(), |queries| {
        queries.revoke_agent_turn(REVOKED, "other", time(3))?;
        queries.revoke_agent_turn(MISSING, "digest-1", time(3))?;
        queries.end_agent_turn(MISSING, time(3)).map(|_| ())
    });
    assert!(
        permits(store.as_ref(), REVOKED, "digest-1"),
        "a revocation of another digest or turn"
    );

    edit(store.as_ref(), |queries| {
        queries.revoke_agent_turn(REVOKED, "digest-1", time(4))?;
        queries.revoke_agent_turn(REVOKED, "digest-1", time(5))?;
        queries.end_agent_turn(ENDED, time(4))?;
        queries.end_agent_turn(ENDED, time(5)).map(|_| ())
    });
    assert!(!permits(store.as_ref(), REVOKED, "digest-1"), "revoked");
    assert!(!permits(store.as_ref(), ENDED, "digest-2"), "ended");
    let mut connection = PgConnection::establish(schema.scoped_url()).unwrap();
    let times = agent_turns::table
        .select((
            agent_turns::id,
            agent_turns::revoked_at,
            agent_turns::ended_at,
        ))
        .order(agent_turns::id)
        .load::<(Uuid, Option<DateTime<Utc>>, Option<DateTime<Utc>>)>(&mut connection)
        .unwrap();
    assert_eq!(
        times,
        [(REVOKED, Some(time(4)), None), (ENDED, None, Some(time(4)))]
    );
}

#[test]
fn a_turn_is_paid_by_its_session_starter_in_the_project_workspace() {
    let Some((_schema, store)) = seeded_store("agent_turn_payer") else {
        return;
    };
    edit(store.as_ref(), |queries| {
        queries.insert_agent_turn(&turn(RUNNING, "digest-1"))
    });

    assert_eq!(
        payer(store.as_ref(), RUNNING),
        Some(AgentTurnPayer {
            workspace: WORKSPACE,
            starter: STARTER,
        })
    );
    assert_eq!(payer(store.as_ref(), MISSING), None, "unknown turn");
}

fn turn(id: Uuid, digest: &str) -> NewAgentTurn {
    NewAgentTurn {
        id,
        session_id: SESSION,
        sandbox_id: SANDBOX,
        model: Default::default(),
        effort: Default::default(),
        stop_cause: None,
        login_id: format!("login-{id}"),
        token_digest: digest.into(),
        started_at: time(1),
        expires_at: time(2),
        github_grant_id: None,
    }
}

fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

/// A migrated scratch schema whose session was started by another member
/// than the creator of its branch.
fn seeded_store(name: &str) -> Option<(ScratchSchema, Arc<dyn Store>)> {
    let schema = ScratchSchema::create(name)?;
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    seed_session(store.as_ref());
    Some((schema, store))
}

fn seed_session(store: &dyn Store) {
    let project = ProjectId(Uuid::from_u128(1));
    let branch = Uuid::from_u128(22);
    let creator = SessionActor {
        id: UserId(Uuid::from_u128(21)),
        name: "Creator".into(),
    };
    let starter = SessionActor {
        id: STARTER,
        name: "Starter".into(),
    };
    edit(store, |queries| {
        queries.insert_organization(&Organization {
            id: WORKSPACE,
            name: "Workspace".into(),
            slug: "workspace".parse().unwrap(),
            version: 1,
            created_at: time(0),
            plan: Plan::Free,
        })?;
        queries.insert_project(&Project {
            id: project,
            organization_id: WORKSPACE,
            name: "Project".into(),
            slug: "project".parse().unwrap(),
            repository: "owner/repository".into(),
            config_path: "mokly.config.json".into(),
            visibility: Visibility::Public,
            require_approval: false,
            automatic_builds: false,
            version: 1,
        })?;
        queries.insert_agent_branch(&AgentBranch {
            id: branch,
            project_id: project,
            name: "starter/project".into(),
            start_branch: "main".into(),
            creator: creator.clone(),
            created_at: time(0),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: SESSION,
            project_id: project,
            agent_branch_id: branch,
            agent: SessionAgent::Claude,
            starter: starter.clone(),
            created_at: time(0),
        })?;
        assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id: SANDBOX,
            project_id: project,
            agent_branch_id: branch,
            restart: false,
            trigger_session_id: SESSION,
            operation_id: Uuid::from_u128(26),
            job_id: Uuid::from_u128(27),
            interval_id: Uuid::from_u128(28),
            at: time(0),
        })?);
        Ok(())
    });
}

fn edit(store: &dyn Store, mut work: impl FnMut(&mut dyn Queries) -> Result<()>) {
    store.transaction(&mut Callback(&mut work)).unwrap();
}

fn permits(store: &dyn Store, id: Uuid, digest: &str) -> bool {
    let mut result = None;
    store
        .read(&mut Callback(&mut |queries| {
            result = Some(queries.agent_turn_permits(id, digest)?);
            Ok(())
        }))
        .unwrap();
    result.unwrap()
}

fn payer(store: &dyn Store, id: Uuid) -> Option<AgentTurnPayer> {
    let mut result = None;
    store
        .read(&mut Callback(&mut |queries| {
            result = Some(queries.agent_turn_payer(id)?);
            Ok(())
        }))
        .unwrap();
    result.unwrap()
}

#[path = "agent_turns/run_tests.rs"]
mod run_tests;

#[path = "agent_turns/deadline_tests.rs"]
mod deadline_tests;
