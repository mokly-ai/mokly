//! The Postgres fixture of the scoped-token tests: one session and its turns.

use std::sync::Arc;

use chrono::{DateTime, TimeDelta, Utc};
use diesel::prelude::*;
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_turn_github_tokens::agent_turn_github_tokens;
use mkc_domain::ids::{OrganizationId, ProjectId, UserId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sandboxes::NewBranchSandbox;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::agent_turns::NewAgentTurn;
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::scoped_tokens::ScopedTokenWrite;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use uuid::Uuid;

pub(super) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(1));
pub(super) const STARTER: UserId = UserId(Uuid::from_u128(21));
const SANDBOX: Uuid = Uuid::from_u128(25);
const SESSION: Uuid = Uuid::from_u128(2);
const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(20));
const BRANCH: Uuid = Uuid::from_u128(22);

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

/// The ID of the token row `id`.
pub(super) fn token(id: u128) -> Uuid {
    Uuid::from_u128(0x7000 + id)
}

/// The digest of the turn token of the turn `id`.
pub(super) fn digest(id: u128) -> String {
    format!("turn-digest-{id}")
}

/// The login ID of the turn `id`.
pub(super) fn login(id: u128) -> String {
    format!("login-{id}")
}

/// A new token `id` of `turn`, written at `at`, that expires 8 hours later.
pub(super) fn write(
    id: u128,
    turn: Uuid,
    at: DateTime<Utc>,
    replaces: Option<Uuid>,
) -> ScopedTokenWrite {
    ScopedTokenWrite {
        id: token(id),
        turn_id: turn,
        secret_key_id: format!("key-{id}"),
        secret: vec![1, 2, id as u8],
        user_token_digest: format!("user-token-{id}"),
        expires_at: Some(at + TimeDelta::hours(8)),
        replaces,
        at,
    }
}

/// The stored state of one token row.
#[derive(Debug, PartialEq, Eq, Queryable)]
pub(super) struct TokenRow {
    pub(super) retired_at: Option<DateTime<Utc>>,
    pub(super) secret_key_id: String,
    pub(super) secret: Vec<u8>,
    pub(super) revoke_attempts: i32,
    pub(super) revoke_due_at: Option<DateTime<Utc>>,
}

/// A never claimed row of the token `id`, retired at `retired_at`.
pub(super) fn unclaimed_row(id: u128, retired_at: Option<DateTime<Utc>>) -> TokenRow {
    TokenRow {
        retired_at,
        secret_key_id: format!("key-{id}"),
        secret: vec![1, 2, id as u8],
        revoke_attempts: 0,
        revoke_due_at: None,
    }
}

/// A migrated scratch schema with one session of the project.
pub(super) struct Fixture {
    pub(super) store: Arc<dyn Store>,
    schema: ScratchSchema,
}

impl Fixture {
    pub(super) fn new(prefix: &str) -> Option<Self> {
        let schema = ScratchSchema::create(prefix)?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let fixture = Self { store, schema };
        fixture.edit(seed);
        Some(fixture)
    }

    /// Run `work` in one transaction and return its value.
    pub(super) fn edit<T>(&self, work: impl FnMut(&mut dyn Queries) -> Result<T>) -> T {
        self.try_edit(work).unwrap()
    }

    /// Run `work` in one transaction and return its value, or `None` when
    /// the transaction fails.
    pub(super) fn try_edit<T>(
        &self,
        mut work: impl FnMut(&mut dyn Queries) -> Result<T>,
    ) -> Option<T> {
        let mut output = None;
        let committed = self.store.transaction(&mut Callback(&mut |queries| {
            output = Some(work(queries)?);
            Ok(())
        }));
        committed.ok().and(output)
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    /// Insert the turn `id` of the session, started at `time(0)`, whose token
    /// has `digest(id)` and expires at `expires_at`.
    pub(super) fn turn(&self, id: u128, expires_at: DateTime<Utc>, grant: Option<Uuid>) -> Uuid {
        let turn = Uuid::from_u128(id);
        self.edit(|queries| {
            queries.insert_agent_turn(&NewAgentTurn {
                id: turn,
                session_id: SESSION,
                sandbox_id: SANDBOX,
                model: Default::default(),
                effort: Default::default(),
                stop_cause: None,
                login_id: login(id),
                token_digest: digest(id),
                started_at: time(0),
                expires_at,
                github_grant_id: grant,
            })
        });
        turn
    }

    /// The stored state of the token `id`.
    pub(super) fn row(&self, id: u128) -> TokenRow {
        agent_turn_github_tokens::table
            .find(token(id))
            .select((
                agent_turn_github_tokens::retired_at,
                agent_turn_github_tokens::secret_key_id,
                agent_turn_github_tokens::secret,
                agent_turn_github_tokens::revoke_attempts,
                agent_turn_github_tokens::revoke_due_at,
            ))
            .first(&mut self.connection())
            .unwrap()
    }

    /// The number of token rows.
    pub(super) fn count(&self) -> i64 {
        agent_turn_github_tokens::table
            .count()
            .get_result(&mut self.connection())
            .unwrap()
    }

    /// The IDs of the token rows, in order.
    pub(super) fn ids(&self) -> Vec<Uuid> {
        agent_turn_github_tokens::table
            .select(agent_turn_github_tokens::id)
            .order(agent_turn_github_tokens::id)
            .load(&mut self.connection())
            .unwrap()
    }
}

fn seed(queries: &mut dyn Queries) -> Result<()> {
    let actor = SessionActor {
        id: STARTER,
        name: "Starter".into(),
    };
    queries.insert_organization(&Organization {
        id: WORKSPACE,
        name: "Workspace".into(),
        slug: "workspace".parse().unwrap(),
        version: 1,
        created_at: time(0),
        plan: Plan::Free,
    })?;
    queries.insert_project(&Project {
        id: PROJECT,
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
        id: BRANCH,
        project_id: PROJECT,
        name: "starter/project".into(),
        start_branch: "main".into(),
        creator: actor.clone(),
        created_at: time(0),
    })?;
    queries.insert_agent_session(&SessionStart {
        id: SESSION,
        project_id: PROJECT,
        agent_branch_id: BRANCH,
        agent: SessionAgent::Claude,
        starter: actor,
        created_at: time(0),
    })?;
    assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
        id: SANDBOX,
        project_id: PROJECT,
        agent_branch_id: BRANCH,
        restart: false,
        trigger_session_id: SESSION,
        operation_id: Uuid::from_u128(26),
        job_id: Uuid::from_u128(27),
        interval_id: Uuid::from_u128(28),
        at: time(0),
    })?);
    Ok(())
}
