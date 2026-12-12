//! Isolated project, fixed runtime inputs and storage inspection for connect tests.

use std::sync::Arc;

use chrono::{DateTime, Utc};
use diesel::prelude::*;
use mkc_api::connect::error::Result;
use mkc_api::connect::service::{ConnectApi, ConnectService, IssuedCode, SandboxStart};
use mkc_api::connect::views::LinkGrant;
use mkc_auth::runtime::{RuntimeMock, hash};
use mkc_db::migration::{DieselMigrations, MigrationRunner};
use mkc_db::schema::connect::connect_links;
use mkc_domain::ids::{OrganizationId, ProjectId};
use mkc_domain::values::{Plan, Visibility};
use mkc_store_interface::connect_code::ConnectCode;
use mkc_store_interface::connect_link::LinkState;
use mkc_store_interface::error;
use mkc_store_interface::organization::Organization;
use mkc_store_interface::project::Project;
use mkc_store_interface::rate_limit::RateLimit;
use mkc_store_interface::store::{Callback, Queries, Store};
use mkc_store_pg::connection::{PgStoreFactory, StoreFactory};
use mkc_store_pg::runtime::SystemRuntime;
use mkc_test_pg::scratch_schema::ScratchSchema;
use serde_json::{Value, json};
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::record_fixture::branch_of;

pub(super) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(7));
pub(super) const SANDBOX: Uuid = Uuid::from_u128(8);
pub(super) const WORKSPACE: OrganizationId = OrganizationId(Uuid::from_u128(9));
/// The agent branch of the sandbox `SANDBOX`.
pub(super) const BRANCH: &str = "topic/work";
pub(super) const PEER: &str = "192.0.2.6";
/// Public route that exchanges a connect code.
pub(super) const EXCHANGE_PATH: &str = "/v1/connect/exchange";
/// Public route that upgrades a link.
pub(super) const LINK_PATH: &str = "/v1/connect/link";

pub(super) fn time(value: &str) -> DateTime<Utc> {
    value.parse().unwrap()
}

pub(super) fn now() -> DateTime<Utc> {
    time("2026-12-04T12:00:00Z")
}

pub(super) fn body(code: &str) -> Value {
    json!({
        "code": code,
        "linkVersion": 1,
        "moklyVersion": "1.2.3-rc.1+linux",
        "platform": "linux",
        "machineLabel": "Builder",
        "checkoutId": "0123456789abcdef",
        "repository": {"host": "github.com", "owner": "acme", "name": "widgets"},
        "configPath": "demo/mokly.config.json",
        "branch": BRANCH,
        "headSha": "0123456789abcdef0123456789abcdef01234567",
    })
}

pub(super) struct Harness {
    store: Arc<dyn Store>,
    schema: ScratchSchema,
}

impl Harness {
    pub(super) fn new() -> Option<Self> {
        let schema = ScratchSchema::create("connect_api")?;
        DieselMigrations.migrate(schema.scoped_url()).unwrap();
        let store = PgStoreFactory {
            runtime: Arc::new(SystemRuntime),
        }
        .connect(schema.scoped_url())
        .unwrap();
        let harness = Self { store, schema };
        harness.transaction(|queries| {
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
                repository: "Acme/widgets".into(),
                config_path: "demo/mokly.config.json".into(),
                visibility: Visibility::Private,
                require_approval: false,
                automatic_builds: false,
                version: 1,
            })
        });
        harness.record(SANDBOX);
        Some(harness)
    }

    pub(super) fn store(&self) -> Arc<dyn Store> {
        self.store.clone()
    }

    /// Issue a code for `sandbox_id`, on its own branch, and give it a record unless it has one.
    pub(super) fn start(&self, sandbox_id: Uuid, sequence: u128) -> IssuedCode {
        self.record(sandbox_id);
        self.service(sequence, now())
            .create_code(&SandboxStart {
                sandbox_id,
                project_id: PROJECT,
                branch: branch_of(sandbox_id),
            })
            .unwrap()
    }

    pub(super) fn service(&self, sequence: u128, at: DateTime<Utc>) -> ConnectService {
        self.service_with_seed(sequence, at, format!("{sequence:032x}").repeat(2))
    }

    pub(super) fn service_with_seed(
        &self,
        sequence: u128,
        at: DateTime<Utc>,
        seed: String,
    ) -> ConnectService {
        self.service_with_clock(sequence, seed, move || at)
    }

    /// Build an exchange service with a clock the caller can move.
    pub(super) fn service_with_clock(
        &self,
        sequence: u128,
        seed: String,
        now: impl Fn() -> DateTime<Utc> + Send + Sync + 'static,
    ) -> ConnectService {
        let runtime = Unimock::new((
            RuntimeMock::now
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| now())),
            RuntimeMock::id
                .each_call(matching!())
                .returns(Uuid::from_u128(sequence)),
            RuntimeMock::secret
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| Ok(seed.clone()))),
        ))
        .no_verify_in_drop();
        ConnectService {
            store: self.store.clone(),
            runtime: Arc::new(runtime),
            app_origin: "https://app.example.com".into(),
            api_origin: "https://api.example.com:8443".into(),
        }
    }

    pub(super) fn exchange_at(
        &self,
        sequence: u128,
        at: DateTime<Utc>,
        body: &Value,
        peer: &str,
    ) -> Result<LinkGrant> {
        self.service(sequence, at)
            .exchange(&serde_json::to_vec(body).unwrap(), peer)
    }

    pub(super) fn code_by_hash(&self, digest: &str) -> Option<ConnectCode> {
        self.transaction(|queries| queries.connect_code(digest))
    }

    pub(super) fn used_at(&self, code: &str) -> Option<DateTime<Utc>> {
        self.code_by_hash(&hash(code)).unwrap().used_at
    }

    pub(super) fn admission_window(&self, peer: &str) -> Option<RateLimit> {
        let key = hash(&format!("connect-exchange:{peer}"));
        self.transaction(|queries| queries.rate_limit(&key))
    }

    pub(super) fn current_link(&self, sandbox_id: Uuid) -> Option<LinkState> {
        self.transaction(|queries| queries.connect_link_state(sandbox_id))
    }

    pub(super) fn stored_links(&self) -> Vec<StoredLink> {
        connect_links::table
            .order(connect_links::id.asc())
            .select(StoredLink::as_select())
            .load(&mut self.connection())
            .unwrap()
    }

    pub(super) fn set_link_end(&self, link_id: Uuid, ended_at: Option<DateTime<Utc>>) {
        diesel::sql_query("UPDATE connect_links SET ended_at = $1 WHERE id = $2")
            .bind::<diesel::sql_types::Nullable<diesel::sql_types::Timestamptz>, _>(ended_at)
            .bind::<diesel::sql_types::Uuid, _>(link_id)
            .execute(&mut self.connection())
            .unwrap();
    }

    pub(super) fn connection(&self) -> PgConnection {
        PgConnection::establish(self.schema.scoped_url()).unwrap()
    }

    /// Return the API's isolated database settings source.
    pub(super) fn schema(&self) -> &ScratchSchema {
        &self.schema
    }

    /// Run `query` in one committed transaction and return its value.
    pub(super) fn transaction<T>(
        &self,
        mut query: impl FnMut(&mut dyn Queries) -> error::Result<T>,
    ) -> T {
        let mut result = None;
        self.store
            .transaction(&mut Callback(&mut |queries| {
                result = Some(query(queries)?);
                Ok(())
            }))
            .unwrap();
        result.unwrap()
    }
}

#[derive(Debug, PartialEq, Eq, Queryable, Selectable)]
#[diesel(table_name = connect_links)]
pub(super) struct StoredLink {
    pub(super) id: Uuid,
    pub(super) sandbox_id: Uuid,
    pub(super) project_id: Uuid,
    pub(super) branch: String,
    pub(super) token_hash: String,
    pub(super) link_version: i32,
    pub(super) mokly_version: String,
    pub(super) platform: String,
    pub(super) machine_label: String,
    pub(super) checkout_id: String,
    pub(super) head_sha: String,
    pub(super) created_at: DateTime<Utc>,
    pub(super) replaced_at: Option<DateTime<Utc>>,
    pub(super) online: bool,
    pub(super) replica_id: Option<Uuid>,
    pub(super) online_changed_at: DateTime<Utc>,
    pub(super) serve_state: Option<String>,
    pub(super) serve_source: Option<String>,
    pub(super) serve_version: Option<String>,
    pub(super) serve_retry_seconds: Option<i32>,
    pub(super) checkout_branch: Option<String>,
    pub(super) goodbye_at: Option<DateTime<Utc>>,
    pub(super) ended_at: Option<DateTime<Utc>>,
}
