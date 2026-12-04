//! Bound runner fixtures and in-process receiver connections.

use std::sync::Arc;

use chrono::DateTime;
use diesel::connection::SimpleConnection;
use diesel::prelude::*;
use diesel::sql_types::{BigInt, Bytea, Text};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::agent_sessions::agent_sessions;
use mkc_domain::values::{Plan, SessionAgent, Visibility};
use mkc_store_interface::agent_sessions::{AgentBranch, SessionActor, SessionStart};
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::store::Callback;
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runner::PgRunnerStore;
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use runner_receiver::protocol::codec::Message;
use runner_receiver::protocol::envelope::{EventEnvelope, EventHeader};
use runner_receiver::protocol::events::{BuiltinEvent, Event};
use runner_receiver::protocol::handshake::{Hello, PROTOCOL_VERSION, Release};
use runner_receiver::protocol::ids::{ProcessStartId, RootId, RunnerId, StreamId};
use runner_receiver::protocol::sensitive::SensitiveString;
use runner_receiver::protocol::wire::{PositiveCount, Timestamp};
use runner_receiver::transport::{Transport, stdio};
use runner_receiver::{
    Acceptance, Receiver, RunnerStore, StoredReceipt, WelcomeOptions, async_trait,
};
use tokio::io::{duplex, split};
use uuid::Uuid;

pub(super) struct Fixture {
    pub(super) runner: RunnerId,
    schema: ScratchSchema,
}

#[derive(QueryableByName)]
struct ReceiptRow {
    #[diesel(sql_type = Text)]
    data: String,
}

impl Fixture {
    pub(super) fn new() -> Option<Self> {
        let schema = ScratchSchema::create("agent_runner_store")?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let now = DateTime::from_timestamp(1_700_000_000, 0).unwrap();
        let workspace = Uuid::from_u128(1).into();
        let project = Uuid::from_u128(2).into();
        let session = Uuid::from_u128(3);
        store
            .transaction(&mut Callback(&mut |queries| {
                queries.insert_organization(&Organization {
                    id: workspace,
                    name: "Workspace".into(),
                    slug: "workspace-one".parse().unwrap(),
                    version: 1,
                    created_at: now,
                    plan: Plan::Free,
                })?;
                queries.insert_project(&Project {
                    id: project,
                    organization_id: workspace,
                    slug: "project-one".parse().unwrap(),
                    repository: "mokly-ai/mokly".into(),
                    config_path: "mokly.config.json".into(),
                    name: "Project".into(),
                    visibility: Visibility::Public,
                    require_approval: false,
                    automatic_builds: false,
                    version: 1,
                })?;
                queries.insert_agent_branch(&AgentBranch {
                    id: Uuid::from_u128(4),
                    project_id: project,
                    name: "starter/lisbon-7k2q".into(),
                    start_branch: "main".into(),
                    creator: SessionActor {
                        id: Uuid::from_u128(5).into(),
                        name: "Starter".into(),
                    },
                    created_at: now,
                })?;
                queries.insert_agent_session(&SessionStart {
                    id: session,
                    project_id: project,
                    agent_branch_id: Uuid::from_u128(4),
                    agent: SessionAgent::Claude,
                    starter: SessionActor {
                        id: Uuid::from_u128(5).into(),
                        name: "Starter".into(),
                    },
                    created_at: now,
                })?;
                Ok(())
            }))
            .unwrap();
        let runner = RunnerId::new("test-runner").unwrap();
        let mut db = PgConnection::establish(schema.scoped_url()).unwrap();
        diesel::update(agent_sessions::table.find(session))
            .set(agent_sessions::runner_id.eq(runner.as_str().as_bytes()))
            .execute(&mut db)
            .unwrap();
        Some(Self { runner, schema })
    }

    pub(super) fn connect(&self) -> Arc<dyn RunnerStore> {
        Arc::new(PgRunnerStore::connect(self.schema.scoped_url(), Arc::new(SystemRuntime)).unwrap())
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    pub(super) fn receipts(&self, stream: &StreamId) -> Vec<StoredReceipt> {
        let mut db = self.connection();
        diesel::sql_query("SELECT receipt::text AS data FROM agent_runner_receipts WHERE runner_id = $1 AND stream_id = $2 ORDER BY event_number")
            .bind::<Bytea, _>(self.runner.as_str().as_bytes())
            .bind::<Bytea, _>(stream.as_str().as_bytes())
            .load::<ReceiptRow>(&mut db).unwrap()
            .into_iter().map(|row| serde_json::from_str(&row.data).unwrap()).collect()
    }

    pub(super) fn checkpoint_count(&self) -> i64 {
        #[derive(QueryableByName)]
        struct CountRow {
            #[diesel(sql_type = BigInt)]
            count: i64,
        }

        let mut db = self.connection();
        diesel::sql_query("SELECT count(*) FROM agent_runner_states")
            .get_result::<CountRow>(&mut db)
            .unwrap()
            .count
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

struct ExpectedRunner(RunnerId);

#[async_trait]
impl Acceptance for ExpectedRunner {
    async fn accept(
        &self,
        hello: &Hello,
        bearer: Option<&SensitiveString>,
    ) -> Option<WelcomeOptions> {
        (hello.runner_id == self.0 && bearer.is_none()).then(WelcomeOptions::default)
    }
}

pub(super) async fn attach(
    store: Arc<dyn RunnerStore>,
    runner: &RunnerId,
    stream: &StreamId,
) -> (Receiver, Box<dyn Transport>) {
    let (backend, client) = duplex(4096);
    let (backend_input, backend_output) = split(backend);
    let (client_input, client_output) = split(client);
    let transport = stdio::attach(client_input, client_output);
    transport
        .send(&Message::Hello(Hello {
            protocol_version: PROTOCOL_VERSION,
            runner_id: runner.clone(),
            stream_id: stream.clone(),
            process_start_id: ProcessStartId::new("fixture-process").unwrap(),
            release: Release {
                version: "0.1.0".into(),
                target: "test".into(),
                features: Vec::new(),
            },
            agents: Vec::new(),
            roots: vec![RootId::new("repo").unwrap()],
            capabilities: Vec::new(),
            extensions: Vec::new(),
            command_budget: None,
            notice_budget: None,
            stop_cancel: None,
        }))
        .await
        .unwrap();
    let backend = Receiver::accept(
        stdio::attach(backend_input, backend_output),
        None,
        store,
        &ExpectedRunner(runner.clone()),
    )
    .await
    .unwrap();
    assert!(matches!(
        receive(transport.as_ref()).await,
        Message::Welcome(_)
    ));
    (backend, transport)
}

pub(super) async fn send(
    transport: &dyn Transport,
    stream: &StreamId,
    number: u64,
    event: BuiltinEvent,
) {
    transport
        .send(&Message::Event(EventEnvelope {
            header: EventHeader {
                stream_id: stream.clone(),
                event_number: PositiveCount::new(number).unwrap(),
                occurred_at: Timestamp::from_millis(0).unwrap(),
            },
            event: Event::Builtin(event),
        }))
        .await
        .unwrap();
}

pub(super) async fn receive(transport: &dyn Transport) -> Message {
    transport
        .receive()
        .await
        .unwrap()
        .unwrap()
        .decode()
        .unwrap()
}

pub(super) async fn confirm(transport: &dyn Transport, number: u64) {
    let message = receive(transport).await;
    assert!(
        matches!(message, Message::Confirm(confirm) if confirm.through_event_number.get() == number)
    );
}
