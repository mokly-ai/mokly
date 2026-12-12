//! The links of the records, as the connect listener writes them, and the reads of the tests.

use std::net::{Ipv4Addr, SocketAddr};

use chrono::{DateTime, Utc};
use diesel::RunQueryDsl;
use diesel::sql_types::{self, BigInt, Integer, Nullable, Text, Timestamptz};
use mkc_domain::ids::OrganizationId;
use mkc_store_interface::agent_sandboxes::SandboxEndCause;
use mkc_store_interface::agent_sessions::SessionEventKind;
use mkc_store_interface::connect_link::{ConnectLink, ConnectPlatform};
use mkc_store_interface::connect_socket::{FinalSocketStatus, SocketClaim};
use mkc_store_interface::error::Result;
use mkc_store_interface::store::Queries;
use uuid::Uuid;

use super::database::Fixture;
use super::records::{Sandbox, branch_name};

/// The replica that holds every link socket of the tests.
const REPLICA: Uuid = Uuid::from_u128(900);

/// The stored columns of a record that the tests check.
#[derive(Debug, diesel::QueryableByName)]
pub(crate) struct Row {
    #[diesel(sql_type = Text)]
    pub(crate) state: String,
    #[diesel(sql_type = Text)]
    pub(crate) setup: String,
    #[diesel(sql_type = Nullable<Text>)]
    pub(crate) end_cause: Option<String>,
    #[diesel(sql_type = Nullable<Text>)]
    pub(crate) job: Option<String>,
    #[diesel(sql_type = Nullable<sql_types::Uuid>)]
    pub(crate) job_id: Option<Uuid>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    pub(crate) job_claimed_until: Option<DateTime<Utc>>,
    #[diesel(sql_type = Integer)]
    pub(crate) job_attempts: i32,
    #[diesel(sql_type = Nullable<Text>)]
    pub(crate) provider_ref: Option<String>,
    #[diesel(sql_type = Nullable<Timestamptz>)]
    pub(crate) renewed_at: Option<DateTime<Utc>>,
}

/// One sandbox entry of the usage ledger.
#[derive(Debug, PartialEq, Eq, diesel::QueryableByName)]
pub(crate) struct LedgerEntry {
    /// The interval ID of the charge.
    #[diesel(sql_type = sql_types::Uuid)]
    pub(crate) interval: Uuid,
    /// The start of the charged part.
    #[diesel(sql_type = Timestamptz)]
    pub(crate) at: DateTime<Utc>,
    /// The charged seconds.
    #[diesel(sql_type = BigInt)]
    pub(crate) seconds: i64,
}

fn link_id(sandbox: Sandbox) -> Uuid {
    Uuid::from_u128(800 + sandbox.number)
}

fn address() -> SocketAddr {
    SocketAddr::from((Ipv4Addr::LOCALHOST, 8090))
}

/// Insert the current link of the record, offline, as an exchange does.
fn exchange(queries: &mut dyn Queries, sandbox: Sandbox, at: DateTime<Utc>) -> Result<()> {
    let branch = branch_name(sandbox.branch.number);
    queries.insert_connect_link(&ConnectLink {
        id: link_id(sandbox),
        sandbox_id: sandbox.id,
        project_id: sandbox.branch.project,
        branch: branch.clone(),
        token_hash: format!("{:064x}", sandbox.number),
        link_version: 1,
        mokly_version: "0.27.0".into(),
        platform: ConnectPlatform::Linux,
        machine_label: sandbox.id.to_string(),
        checkout_id: "0123456789abcdef".into(),
        head_sha: "a".repeat(40),
        checkout_branch: Some(branch),
        created_at: at,
    })
}

impl Fixture {
    /// Give the record a current link that is online from `at`.
    pub(crate) fn online(&self, sandbox: Sandbox, at: DateTime<Utc>) {
        self.write(|queries| {
            exchange(queries, sandbox, at)?;
            assert!(
                queries
                    .claim_connect_socket(link_id(sandbox), REPLICA, address(), at)?
                    .is_some()
            );
            Ok(())
        });
    }

    /// Give the record a current link that was online at `online` and is offline from
    /// `offline`.
    pub(crate) fn offline(&self, sandbox: Sandbox, online: DateTime<Utc>, offline: DateTime<Utc>) {
        self.write(|queries| {
            exchange(queries, sandbox, online)?;
            let since = queries
                .claim_connect_socket(link_id(sandbox), REPLICA, address(), online)?
                .unwrap();
            let claim = SocketClaim {
                link_id: link_id(sandbox),
                replica_id: REPLICA,
                since,
            };
            assert!(queries.release_connect_socket(
                claim,
                offline,
                &FinalSocketStatus::default()
            )?);
            Ok(())
        });
    }

    /// Bring the offline link of the record back online at `at`, as a reconnect does.
    pub(crate) fn reconnect(&self, sandbox: Sandbox, at: DateTime<Utc>) {
        self.write(|queries| {
            assert!(
                queries
                    .claim_connect_socket(link_id(sandbox), REPLICA, address(), at)?
                    .is_some()
            );
            Ok(())
        });
    }

    /// Read the stored columns of the record.
    pub(crate) fn row(&self, sandbox: Sandbox) -> Row {
        diesel::sql_query(
            "SELECT state, setup, end_cause, job, job_id, job_claimed_until, job_attempts,
                provider_ref, renewed_at
             FROM agent_branch_sandboxes WHERE id = $1",
        )
        .bind::<sql_types::Uuid, _>(sandbox.id)
        .get_result(&mut *self.connection())
        .unwrap()
    }

    /// The sandbox entries of the usage ledger of a workspace, in time order.
    pub(crate) fn ledger(&self, workspace: OrganizationId) -> Vec<LedgerEntry> {
        diesel::sql_query(
            "SELECT sandbox_interval_id AS interval, occurred_at AS at, seconds
             FROM agent_usage_entries
             WHERE organization_id = $1 AND sandbox_interval_id IS NOT NULL
             ORDER BY occurred_at",
        )
        .bind::<sql_types::Uuid, _>(workspace.0)
        .load(&mut *self.connection())
        .unwrap()
    }

    /// The causes of the `sandbox` events of a session, in log order.
    pub(crate) fn causes(&self, session: Uuid) -> Vec<SandboxEndCause> {
        self.write(|queries| {
            Ok(queries
                .agent_session_events(session, 0, 100)?
                .into_iter()
                .filter_map(|event| match event.kind {
                    SessionEventKind::Sandbox { cause } => Some(cause),
                    _ => None,
                })
                .collect())
        })
    }
}
