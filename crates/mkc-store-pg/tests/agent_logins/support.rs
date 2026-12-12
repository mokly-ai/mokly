//! Postgres fixture and sealed writes for agent login tests.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_logins::agent_logins::{
    self, created_at, secret, secret_key_id, updated_at,
};
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, SessionAgent};
use mkc_store_interface::agent_logins::{
    AgentLogin, AgentLoginKind, AgentLoginOwner, AgentLoginWrite,
};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

pub(super) const AGENT: SessionAgent = SessionAgent::Claude;
pub(super) const USER: UserId = UserId(Uuid::from_u128(1));
pub(super) const OTHER_USER: UserId = UserId(Uuid::from_u128(2));
pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(3));
pub(super) const OTHER_WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(4));
pub(super) const PERSONAL: AgentLoginOwner = AgentLoginOwner::User(USER);
pub(super) const WORKSPACE_OWNER: AgentLoginOwner = AgentLoginOwner::Organization(WORKSPACE);

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

pub(super) fn write(owner: AgentLoginOwner, id: u128, kind: AgentLoginKind) -> AgentLoginWrite {
    AgentLoginWrite {
        id: Uuid::from_u128(id),
        owner,
        agent: AGENT,
        kind,
        secret_key_id: "first-key".into(),
        secret: vec![1, 2, 3],
        at: time(0),
    }
}

pub(super) fn replacement() -> AgentLoginWrite {
    AgentLoginWrite {
        at: time(1),
        secret_key_id: "new-key".into(),
        secret: vec![6, 7, 8],
        ..write(PERSONAL, 6, AgentLoginKind::Endpoint)
    }
}

pub(super) fn insert(
    connection: &mut PgConnection,
    owner: AgentLoginOwner,
    id: u128,
    agent: &str,
    kind: &str,
) -> QueryResult<usize> {
    let (subject_kind, subject_id) = owner.subject();
    diesel::insert_into(agent_logins::table)
        .values((
            agent_logins::id.eq(Uuid::from_u128(id)),
            agent_logins::subject_kind.eq(subject_kind),
            agent_logins::subject_id.eq(subject_id),
            agent_logins::agent.eq(agent),
            agent_logins::kind.eq(kind),
            agent_logins::secret_key_id.eq("key"),
            agent_logins::secret.eq(vec![1_u8]),
            agent_logins::created_at.eq(time(0)),
            agent_logins::updated_at.eq(time(0)),
        ))
        .execute(connection)
}

pub(super) struct Fixture {
    pub(super) store: Arc<dyn Store>,
    schema: ScratchSchema,
}

impl Fixture {
    pub(super) fn new() -> Option<Self> {
        let schema = ScratchSchema::create("agent_logins_store")?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let fixture = Self { store, schema };
        fixture.edit(|queries| {
            for (id, email) in [
                (USER, "member@example.test"),
                (OTHER_USER, "other@example.test"),
            ] {
                queries.insert_user(&User {
                    id,
                    email: email.into(),
                    name: "Member".into(),
                    created_at: time(0),
                })?;
            }
            for (id, slug) in [(WORKSPACE, "team"), (OTHER_WORKSPACE, "other")] {
                queries.insert_organization(&Organization {
                    id,
                    name: slug.into(),
                    slug: slug.parse().unwrap(),
                    version: 1,
                    created_at: time(0),
                    plan: Plan::Free,
                })?;
            }
            Ok(())
        });
        Some(fixture)
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    pub(super) fn edit(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<()>) {
        self.store.transaction(&mut Callback(&mut work)).unwrap();
    }

    pub(super) fn read<T>(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
        let mut result = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                result = Some(work(queries)?);
                Ok(())
            }))
            .unwrap();
        result.unwrap()
    }

    pub(super) fn login(&self, owner: AgentLoginOwner) -> Option<AgentLogin> {
        self.read(|queries| queries.agent_login(owner, AGENT))
    }

    pub(super) fn assert_replacement(&self, id: Uuid) {
        assert_eq!(
            self.login(PERSONAL),
            Some(AgentLogin {
                id,
                kind: AgentLoginKind::Endpoint,
                refused: false,
            })
        );
        let stored = agent_logins::table
            .select((
                agent_logins::id,
                created_at,
                updated_at,
                secret_key_id,
                secret,
            ))
            .load::<(Uuid, DateTime<Utc>, DateTime<Utc>, String, Vec<u8>)>(&mut self.connection())
            .unwrap();
        assert_eq!(
            stored,
            [(id, time(1), time(1), "new-key".into(), vec![6, 7, 8])]
        );
    }
}
