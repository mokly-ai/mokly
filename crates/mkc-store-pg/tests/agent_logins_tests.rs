//! Agent login integrity and selection against the embedded Postgres schema.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use diesel::result::{DatabaseErrorKind, Error as DatabaseError};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_logins::agent_logins;
use mkc_domain::ids::{OrganizationId, UserId};
use mkc_domain::values::{Plan, SessionAgent};
use mkc_store_interface::agent_logins::{
    AgentLogin, AgentLoginKind, AgentLoginOwner, AgentLoginWrite, TurnLogin,
};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_interface::user::User;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

const AGENT: SessionAgent = SessionAgent::Claude;
const USER: UserId = UserId(Uuid::from_u128(1));
const OTHER_USER: UserId = UserId(Uuid::from_u128(2));
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(3));
const OTHER_WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(4));
const PERSONAL: AgentLoginOwner = AgentLoginOwner::User(USER);
const WORKSPACE_OWNER: AgentLoginOwner = AgentLoginOwner::Organization(WORKSPACE);

#[test]
fn replacing_keeps_the_id_and_removing_before_connecting_changes_it() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let first = write(PERSONAL, 5, AgentLoginKind::ApiKey);
    fixture.edit(|queries| queries.save_agent_login(&first));
    let old = fixture.login(PERSONAL).unwrap();
    fixture.edit(|queries| {
        let id = queries.lock_agent_login_id(PERSONAL, AGENT)?.unwrap();
        assert_eq!(id, first.id);
        queries.save_agent_login(&AgentLoginWrite {
            id,
            at: time(1),
            secret_key_id: "new-key".into(),
            secret: vec![6, 7, 8],
            ..write(PERSONAL, 6, AgentLoginKind::Endpoint)
        })
    });
    assert_eq!(old.kind, AgentLoginKind::ApiKey);
    assert_eq!(
        fixture.login(PERSONAL),
        Some(AgentLogin {
            id: first.id,
            kind: AgentLoginKind::Endpoint,
        })
    );
    let stored = agent_logins::table
        .find(first.id)
        .select((
            agent_logins::created_at,
            agent_logins::updated_at,
            agent_logins::secret_key_id,
            agent_logins::secret,
        ))
        .first::<(DateTime<Utc>, DateTime<Utc>, String, Vec<u8>)>(&mut fixture.connection())
        .unwrap();
    assert_eq!(stored, (time(0), time(1), "new-key".into(), vec![6, 7, 8]));

    fixture.edit(|queries| {
        queries.delete_agent_login(PERSONAL, AGENT)?;
        queries.delete_agent_login(PERSONAL, AGENT)
    });
    assert_eq!(fixture.login(PERSONAL), None);
    let new = write(PERSONAL, 7, AgentLoginKind::ApiKey);
    fixture.edit(|queries| queries.save_agent_login(&new));
    assert_eq!(fixture.login(PERSONAL).unwrap().id, new.id);
}

#[test]
fn owner_deletion_cascades_only_to_its_own_login() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    fixture.edit(|queries| {
        queries.save_agent_login(&write(PERSONAL, 5, AgentLoginKind::ApiKey))?;
        queries.save_agent_login(&write(WORKSPACE_OWNER, 6, AgentLoginKind::ApiKey))
    });
    fixture.edit(|queries| queries.delete_user(USER));
    assert_eq!(fixture.login(PERSONAL), None);
    assert_eq!(
        fixture.login(WORKSPACE_OWNER).unwrap().id,
        Uuid::from_u128(6)
    );
    fixture.edit(|queries| queries.delete_organization(WORKSPACE));
    assert_eq!(fixture.login(WORKSPACE_OWNER), None);
}

#[test]
fn the_database_limits_each_owner_to_one_login_per_agent_and_workspace_kinds() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let connection = &mut fixture.connection();
    insert(connection, PERSONAL, 5, "claude", "subscription").unwrap();
    insert(connection, PERSONAL, 6, "codex", "api-key").unwrap();
    insert(connection, WORKSPACE_OWNER, 7, "claude", "endpoint").unwrap();

    assert!(matches!(
        insert(connection, PERSONAL, 8, "claude", "api-key"),
        Err(DatabaseError::DatabaseError(
            DatabaseErrorKind::UniqueViolation,
            _
        ))
    ));
    let error = insert(connection, WORKSPACE_OWNER, 9, "codex", "subscription").unwrap_err();
    assert!(matches!(
        error,
        DatabaseError::DatabaseError(DatabaseErrorKind::CheckViolation, detail)
            if detail.constraint_name() == Some("agent_logins_subscription_owner")
    ));
}

#[test]
fn metadata_reads_work_without_secret_columns_and_choose_only_the_turn_owners() {
    let Some(fixture) = Fixture::new() else {
        return;
    };
    let personal = write(PERSONAL, 5, AgentLoginKind::Subscription);
    let workspace = write(WORKSPACE_OWNER, 6, AgentLoginKind::Endpoint);
    fixture.edit(|queries| {
        queries.save_agent_login(&personal)?;
        queries.save_agent_login(&workspace)
    });
    let connection = &mut fixture.connection();
    diesel::sql_query("ALTER TABLE agent_logins RENAME COLUMN secret TO hidden_secret")
        .execute(connection)
        .unwrap();
    diesel::sql_query("ALTER TABLE agent_logins RENAME COLUMN secret_key_id TO hidden_key_id")
        .execute(connection)
        .unwrap();
    let personal = AgentLogin {
        id: personal.id,
        kind: AgentLoginKind::Subscription,
    };
    let workspace = AgentLogin {
        id: workspace.id,
        kind: AgentLoginKind::Endpoint,
    };
    assert_eq!(fixture.login(PERSONAL), Some(personal));
    assert_eq!(fixture.login(WORKSPACE_OWNER), Some(workspace));
    assert_eq!(
        fixture.select(USER, WORKSPACE),
        TurnLogin::Personal(personal)
    );
    assert_eq!(
        fixture.select(USER, OTHER_WORKSPACE),
        TurnLogin::Personal(personal)
    );
    assert_eq!(
        fixture.select(OTHER_USER, WORKSPACE),
        TurnLogin::Workspace(workspace)
    );
    assert_eq!(
        fixture.select(OTHER_USER, OTHER_WORKSPACE),
        TurnLogin::MoklyCredits
    );
}

fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

fn write(owner: AgentLoginOwner, id: u128, kind: AgentLoginKind) -> AgentLoginWrite {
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

fn insert(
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

struct Fixture {
    store: Arc<dyn Store>,
    schema: ScratchSchema,
}

impl Fixture {
    fn new() -> Option<Self> {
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

    fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    fn edit(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<()>) {
        self.store.transaction(&mut Callback(&mut work)).unwrap();
    }

    fn read<T>(&self, mut work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
        let mut result = None;
        self.store
            .read(&mut Callback(&mut |queries| {
                result = Some(work(queries)?);
                Ok(())
            }))
            .unwrap();
        result.unwrap()
    }

    fn login(&self, owner: AgentLoginOwner) -> Option<AgentLogin> {
        self.read(|queries| queries.agent_login(owner, AGENT))
    }

    fn select(&self, starter: UserId, workspace: OrganizationId) -> TurnLogin {
        self.read(|queries| {
            Ok(queries
                .turn_login_candidates(starter, workspace, AGENT)?
                .select())
        })
    }
}
