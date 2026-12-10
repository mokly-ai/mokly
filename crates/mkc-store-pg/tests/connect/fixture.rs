//! Isolated Postgres project, sandbox records and connect records for store tests.

use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::connect::connect_links;
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sandboxes::{NewBranchSandbox, SandboxEndCause};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::connect_code::ConnectCode;
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_database::ScratchDatabase;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

pub(super) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(1));
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(2));
pub(super) const SANDBOX: Uuid = Uuid::from_u128(3);
pub(super) const FIRST_LINK: Uuid = Uuid::from_u128(4);
pub(super) const SECOND_LINK: Uuid = Uuid::from_u128(5);
pub(super) const REPLICA: Uuid = Uuid::from_u128(6);

pub(super) fn sandbox_branch(id: Uuid) -> Uuid {
    Uuid::from_u128(id.as_u128() + 200)
}

pub(super) fn address() -> SocketAddr {
    SocketAddr::from((Ipv4Addr::LOCALHOST, 8090))
}

pub(super) fn time(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

pub(super) fn now() -> DateTime<Utc> {
    time("2026-12-04T12:00:00Z")
}

pub(super) fn database() -> Option<(Arc<dyn Store>, ScratchSchema)> {
    let schema = ScratchSchema::create("connect_store")?;
    let store = migrated_store(schema.scoped_url());
    Some((store, schema))
}

pub(super) fn database_with_public_schema() -> (ScratchDatabase, Arc<dyn Store>) {
    let database =
        ScratchDatabase::create("screen_grant").expect("the screen grant tests require Postgres");
    let store = migrated_store(database.url());
    (database, store)
}

fn migrated_store(url: &str) -> Arc<dyn Store> {
    DieselMigrations.migrate(url).unwrap();
    let store = PgStoreFactory {
        runtime: Arc::new(SystemRuntime),
    }
    .connect(url)
    .unwrap();
    store
        .transaction(&mut Callback(&mut |queries| {
            queries.insert_organization(&Organization {
                id: WORKSPACE,
                name: "Acme".into(),
                slug: "acme".parse().unwrap(),
                version: 1,
                created_at: now(),
                plan: Plan::Free,
            })?;
            queries.insert_project(&Project {
                id: PROJECT,
                organization_id: WORKSPACE,
                name: "Widgets".into(),
                slug: "widgets".parse().unwrap(),
                repository: "acme/widgets".into(),
                config_path: "mokly.config.json".into(),
                visibility: Visibility::Private,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            })
        }))
        .unwrap();
    sandbox(store.as_ref(), SANDBOX, "topic/work");
    store
}

/// Give the sandbox `id` a record that has not ended, on its own agent branch `name`.
pub(super) fn sandbox(store: &dyn Store, id: Uuid, name: &str) {
    let offset = |by: u128| Uuid::from_u128(id.as_u128() + by);
    let starter = SessionActor {
        id: offset(100).into(),
        name: "Starter".into(),
    };
    assert!(commit(store, |queries| {
        queries.insert_agent_branch(&AgentBranch {
            id: sandbox_branch(id),
            project_id: PROJECT,
            name: name.into(),
            start_branch: "main".into(),
            creator: starter.clone(),
            created_at: now(),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: offset(300),
            project_id: PROJECT,
            agent_branch_id: sandbox_branch(id),
            agent: SessionAgent::Claude,
            starter: starter.clone(),
            created_at: now(),
        })?;
        queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id,
            project_id: PROJECT,
            agent_branch_id: sandbox_branch(id),
            restart: false,
            trigger_session_id: offset(300),
            operation_id: offset(400),
            job_id: offset(500),
            interval_id: offset(600),
            at: now(),
        })
    }));
}

/// End the record of the sandbox `id` at `at`.
pub(super) fn end_sandbox(store: &dyn Store, id: Uuid, at: DateTime<Utc>) {
    let job = Uuid::from_u128(id.as_u128() + 700);
    assert!(commit(store, |queries| {
        queries.end_agent_branch_sandbox(id, at, SandboxEndCause::Lost, job)
    }));
}

/// Run `work` in one committed transaction and return its value.
fn commit<T>(store: &dyn Store, mut work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
    let mut output = None;
    store
        .transaction(&mut Callback(&mut |queries| {
            output = Some(work(queries)?);
            Ok(())
        }))
        .unwrap();
    output.unwrap()
}

pub(super) fn code(digit: char, expires_at: DateTime<Utc>) -> ConnectCode {
    ConnectCode {
        code_hash: digit.to_string().repeat(64),
        sandbox_id: SANDBOX,
        project_id: PROJECT,
        branch: "topic/work".into(),
        created_at: now(),
        expires_at,
        used_at: None,
    }
}

pub(super) fn link(id: Uuid, created_at: DateTime<Utc>) -> ConnectLink {
    ConnectLink {
        id,
        sandbox_id: SANDBOX,
        project_id: PROJECT,
        branch: "topic/work".into(),
        token_hash: format!("{:064x}", id.as_u128()),
        link_version: 1,
        mokly_version: "1.2.3".into(),
        platform: ConnectPlatform::Macos,
        machine_label: "sandbox".into(),
        checkout_id: "0123456789abcdef".into(),
        head_sha: "0123456789abcdef0123456789abcdef01234567".into(),
        checkout_branch: Some("topic/work".into()),
        created_at,
    }
}

pub(super) fn read<T>(
    store: &dyn Store,
    mut query: impl FnMut(&mut dyn Queries) -> Result<T>,
) -> T {
    let mut output = None;
    store
        .read(&mut Callback(&mut |queries| {
            output = Some(query(queries)?);
            Ok(())
        }))
        .unwrap();
    output.unwrap()
}

pub(super) fn write<T>(
    store: &dyn Store,
    mut query: impl FnMut(&mut dyn Queries) -> Result<T>,
) -> T {
    let mut output = None;
    store
        .autocommit(&mut Callback(&mut |queries| {
            output = Some(query(queries)?);
            Ok(())
        }))
        .unwrap();
    output.unwrap()
}

pub(super) fn end(connection: &mut PgConnection, id: Uuid, at: DateTime<Utc>) {
    assert_eq!(
        diesel::update(connect_links::table.find(id))
            .set(connect_links::ended_at.eq(at))
            .execute(connection)
            .unwrap(),
        1
    );
}
