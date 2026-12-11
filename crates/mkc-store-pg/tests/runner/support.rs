//! Runner stores bound to seeded sandbox records, and in-process receiver connections.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use diesel::sql_types::{self, BigInt, Bytea, Text};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_runner_commands::{NewRunnerCommand, QueuedRunnerCommand};
use mkc_store_interface::agent_sandboxes::NewBranchSandbox;
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::error::Result;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runner::RunnerStores;
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use runner_receiver::protocol::ids::{RunnerId, StreamId};
use runner_receiver::{RunnerStore, StoredReceipt};
use uuid::Uuid;

/// The workspace of the fixture's project.
pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(1));
/// The sandbox record of the fixture's runner.
pub(super) const SANDBOX: Uuid = Uuid::from_u128(40);
/// The sandbox record of another branch of the project.
pub(super) const OTHER_SANDBOX: Uuid = Uuid::from_u128(41);

pub(super) struct Fixture {
    pub(super) runner: RunnerId,
    /// The platform store, which shares its pool with the runner stores.
    pub(super) store: Arc<dyn Store>,
    runners: Arc<dyn RunnerStores>,
    schema: ScratchSchema,
}

#[derive(QueryableByName)]
struct TextRow {
    #[diesel(sql_type = Text)]
    data: String,
}

#[derive(QueryableByName)]
struct CountRow {
    #[diesel(sql_type = BigInt)]
    count: i64,
}

#[derive(QueryableByName)]
struct StateRow {
    #[diesel(sql_type = sql_types::Uuid)]
    sandbox_id: Uuid,
    #[diesel(sql_type = Text)]
    data: String,
}

pub(super) fn time(seconds: i64) -> DateTime<Utc> {
    DateTime::from_timestamp(1_700_000_000 + seconds, 0).unwrap()
}

impl Fixture {
    pub(super) fn new() -> Option<Self> {
        let schema = ScratchSchema::create("agent_runner_store")?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let stores = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect_stores(schema.scoped_url())
        .unwrap();
        stores
            .store
            .transaction(&mut Callback(&mut |queries| seed(queries)))
            .unwrap();
        Some(Self {
            runner: RunnerId::new("test-runner").unwrap(),
            store: stores.store,
            runners: stores.runners,
            schema,
        })
    }

    /// A new runner store bound to the fixture runner's sandbox record.
    pub(super) fn connect(&self) -> Arc<dyn RunnerStore> {
        self.bind(SANDBOX)
    }

    pub(super) fn bind(&self, sandbox: Uuid) -> Arc<dyn RunnerStore> {
        self.runners.bind(sandbox)
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    pub(super) fn receipts(&self, stream: &StreamId) -> Vec<StoredReceipt> {
        let mut db = self.connection();
        diesel::sql_query("SELECT receipt::text AS data FROM agent_runner_receipts WHERE runner_id = $1 AND stream_id = $2 ORDER BY event_number")
            .bind::<Bytea, _>(self.runner.as_str().as_bytes())
            .bind::<Bytea, _>(stream.as_str().as_bytes())
            .load::<TextRow>(&mut db).unwrap()
            .into_iter().map(|row| serde_json::from_str(&row.data).unwrap()).collect()
    }

    pub(super) fn checkpoint_count(&self) -> i64 {
        let mut db = self.connection();
        diesel::sql_query("SELECT count(*) FROM agent_runner_states")
            .get_result::<CountRow>(&mut db)
            .unwrap()
            .count
    }

    /// The stored row of the fixture's runner: its sandbox record and its checkpoint text.
    pub(super) fn state_row(&self) -> Option<(Uuid, String)> {
        let mut db = self.connection();
        diesel::sql_query(
            "SELECT sandbox_id, state::text AS data FROM agent_runner_states WHERE runner_id = $1",
        )
        .bind::<Bytea, _>(self.runner.as_str().as_bytes())
        .get_result::<StateRow>(&mut db)
        .optional()
        .unwrap()
        .map(|row| (row.sandbox_id, row.data))
    }

    /// Queue a command of `turn` for `sandbox` in a committed platform transaction.
    pub(super) fn queue(&self, sandbox: Uuid, command: &str, turn: &str) {
        self.store
            .transaction(&mut Callback(&mut |queries| {
                assert!(queries.queue_agent_runner_command(&NewRunnerCommand {
                    sandbox_id: sandbox,
                    command_id: command.into(),
                    turn_id: turn.into(),
                    secret_key_id: "key-1".into(),
                    sealed: vec![1, 2, 3],
                    created_at: time(1),
                })?);
                Ok(())
            }))
            .unwrap();
    }

    /// The command IDs that wait for `sandbox`, in queue order.
    pub(super) fn waiting(&self, sandbox: Uuid) -> Vec<String> {
        let mut commands = Vec::<QueuedRunnerCommand>::new();
        self.store
            .read(&mut Callback(&mut |queries| {
                commands = queries.waiting_agent_runner_commands(sandbox)?;
                Ok(())
            }))
            .unwrap();
        commands
            .into_iter()
            .map(|command| command.command_id)
            .collect()
    }

    pub(super) fn conflict_on_first_receipt_commit(&self) {
        let mut db = self.connection();
        db.batch_execute(
            "CREATE SEQUENCE receipt_commit_attempts;
             CREATE FUNCTION conflict_first_commit() RETURNS trigger LANGUAGE plpgsql AS $$
             BEGIN
                 IF nextval('receipt_commit_attempts') = 1 THEN
                     RAISE SQLSTATE '40001' USING MESSAGE = 'test receipt commit conflict';
                 END IF;
                 RETURN NEW;
             END;
             $$;
             CREATE CONSTRAINT TRIGGER receipt_commit_conflict
                 AFTER INSERT ON agent_runner_receipts DEFERRABLE INITIALLY DEFERRED
                 FOR EACH ROW EXECUTE FUNCTION conflict_first_commit();",
        )
        .unwrap();
    }
}

/// The workspace, its project, and two agent branches, each with a session and a sandbox record.
fn seed(queries: &mut dyn Queries) -> Result<()> {
    let project = ProjectId(Uuid::from_u128(2));
    queries.insert_organization(&Organization {
        id: WORKSPACE,
        name: "Workspace".into(),
        slug: "workspace-one".parse().unwrap(),
        version: 1,
        created_at: time(0),
        plan: Plan::Free,
    })?;
    queries.insert_project(&Project {
        id: project,
        organization_id: WORKSPACE,
        slug: "project-one".parse().unwrap(),
        repository: "mokly-ai/mokly".into(),
        config_path: "mokly.config.json".into(),
        name: "Project".into(),
        visibility: Visibility::Public,
        require_approval: false,
        automatic_builds: false,
        version: 1,
    })?;
    let starter = SessionActor {
        id: Uuid::from_u128(5).into(),
        name: "Starter".into(),
    };
    for (sandbox, number, name) in [
        (SANDBOX, 10, "starter/lisbon-7k2q"),
        (OTHER_SANDBOX, 20, "starter/porto-9x8z"),
    ] {
        let (branch, session) = (Uuid::from_u128(number), Uuid::from_u128(number + 1));
        queries.insert_agent_branch(&AgentBranch {
            id: branch,
            project_id: project,
            name: name.into(),
            start_branch: "main".into(),
            creator: starter.clone(),
            created_at: time(0),
        })?;
        queries.insert_agent_session(&SessionStart {
            id: session,
            project_id: project,
            agent_branch_id: branch,
            agent: SessionAgent::Claude,
            starter: starter.clone(),
            created_at: time(0),
        })?;
        assert!(queries.insert_agent_branch_sandbox(&NewBranchSandbox {
            id: sandbox,
            project_id: project,
            agent_branch_id: branch,
            restart: false,
            trigger_session_id: session,
            operation_id: Uuid::from_u128(number + 2),
            job_id: Uuid::from_u128(number + 3),
            interval_id: Uuid::from_u128(number + 4),
            at: time(0),
        })?);
    }
    Ok(())
}
