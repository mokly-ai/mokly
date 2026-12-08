//! Turn records of the model gateway against Postgres.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_sessions::agent_turns;
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

const SESSION: Uuid = Uuid::from_u128(2);
const REVOKED: Uuid = Uuid::from_u128(3);
const ENDED: Uuid = Uuid::from_u128(4);
const MISSING: Uuid = Uuid::from_u128(99);

#[test]
fn turn_permits_require_the_live_row_and_matching_digest() {
    let Some(schema) = ScratchSchema::create("agent_turns_store") else {
        return;
    };
    DieselMigrations.migrate(schema.scoped_url()).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(schema.scoped_url())
    .unwrap();
    seed_session(store.as_ref());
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
        queries.end_agent_turn(MISSING, time(3))
    });
    assert!(
        permits(store.as_ref(), REVOKED, "digest-1"),
        "a revocation of another digest or turn"
    );

    edit(store.as_ref(), |queries| {
        queries.revoke_agent_turn(REVOKED, "digest-1", time(4))?;
        queries.revoke_agent_turn(REVOKED, "digest-1", time(5))?;
        queries.end_agent_turn(ENDED, time(4))?;
        queries.end_agent_turn(ENDED, time(5))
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

fn turn(id: Uuid, digest: &str) -> NewAgentTurn {
    NewAgentTurn {
        id,
        session_id: SESSION,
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

fn seed_session(store: &dyn Store) {
    let workspace = OrganizationId(Uuid::from_u128(20));
    let project = ProjectId(Uuid::from_u128(1));
    let branch = Uuid::from_u128(22);
    let actor = SessionActor {
        id: UserId(Uuid::from_u128(21)),
        name: "Starter".into(),
    };
    edit(store, |queries| {
        queries.insert_organization(&Organization {
            id: workspace,
            name: "Workspace".into(),
            slug: "workspace".parse().unwrap(),
            version: 1,
            created_at: time(0),
            plan: Plan::Free,
        })?;
        queries.insert_project(&Project {
            id: project,
            organization_id: workspace,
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
            creator: actor.clone(),
            created_at: time(0),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: SESSION,
            project_id: project,
            agent_branch_id: branch,
            agent: SessionAgent::Claude,
            starter: actor.clone(),
            created_at: time(0),
        })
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
