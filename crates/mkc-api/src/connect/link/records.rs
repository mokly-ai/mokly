//! Store boundary for blocking connect link queries.

use std::net::SocketAddr;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use mkc_store_interface::connect_link::ServeState;
use mkc_store_interface::connect_socket::{
    FinalSocketStatus, LinkCheck, LinkRoute, SocketClaim, TokenLink,
};
use mkc_store_interface::error::{Error, ErrorResultExt, Result};
use mkc_store_interface::store::{Callback, Queries, Store};
use tokio::task::spawn_blocking;
use uuid::Uuid;

use super::State;

#[cfg_attr(test, unimock::unimock(api = LinkRecordsMock))]
pub(super) trait LinkRecords: Send + Sync {
    fn find_token(&self, token_hash: &str) -> Result<Option<TokenLink>>;
    fn claim(
        &self,
        link_id: Uuid,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<Option<DateTime<Utc>>>;
    fn release(
        &self,
        claim: SocketClaim,
        now: DateTime<Utc>,
        status: &FinalSocketStatus,
    ) -> Result<bool>;
    fn check(&self, link_id: Uuid) -> Result<Option<LinkCheck>>;
    /// Find the stored owner and internal address of an online link.
    fn route(&self, link_id: Uuid) -> Result<Option<LinkRoute>>;
    fn record_serve(&self, claim: SocketClaim, serve: &ServeState) -> Result<bool>;
    fn record_branch(&self, claim: SocketClaim, branch: Option<&str>) -> Result<bool>;
    fn record_goodbye(&self, link_id: Uuid, now: DateTime<Utc>) -> Result<()>;
    fn heartbeat(&self, replica_id: Uuid, address: SocketAddr, now: DateTime<Utc>) -> Result<()>;
    fn sweep_stale(
        &self,
        stale_at_or_before: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Result<Vec<Uuid>>;
    fn end_ended(&self, now: DateTime<Utc>) -> Result<Vec<Uuid>>;
}

pub(super) struct StoreLinkRecords {
    pub(super) store: Arc<dyn Store>,
}

impl LinkRecords for StoreLinkRecords {
    fn find_token(&self, token_hash: &str) -> Result<Option<TokenLink>> {
        self.read(|queries| queries.find_connect_token(token_hash))
    }

    fn claim(
        &self,
        link_id: Uuid,
        replica_id: Uuid,
        address: SocketAddr,
        now: DateTime<Utc>,
    ) -> Result<Option<DateTime<Utc>>> {
        self.write(|queries| queries.claim_connect_socket(link_id, replica_id, address, now))
    }

    fn release(
        &self,
        claim: SocketClaim,
        now: DateTime<Utc>,
        status: &FinalSocketStatus,
    ) -> Result<bool> {
        self.write(|queries| queries.release_connect_socket(claim, now, status))
    }

    fn check(&self, link_id: Uuid) -> Result<Option<LinkCheck>> {
        self.read(|queries| queries.check_connect_link(link_id))
    }

    fn route(&self, link_id: Uuid) -> Result<Option<LinkRoute>> {
        self.read(|queries| queries.find_connect_screen_route(link_id))
    }

    fn record_serve(&self, claim: SocketClaim, serve: &ServeState) -> Result<bool> {
        self.write(|queries| queries.record_connect_serve(claim, serve))
    }

    fn record_branch(&self, claim: SocketClaim, branch: Option<&str>) -> Result<bool> {
        self.write(|queries| queries.record_connect_branch(claim, branch))
    }

    fn record_goodbye(&self, link_id: Uuid, now: DateTime<Utc>) -> Result<()> {
        self.write(|queries| queries.record_connect_goodbye(link_id, now))
    }

    fn heartbeat(&self, replica_id: Uuid, address: SocketAddr, now: DateTime<Utc>) -> Result<()> {
        self.write(|queries| queries.heartbeat_connect_replica(replica_id, address, now))
    }

    fn sweep_stale(
        &self,
        stale_at_or_before: DateTime<Utc>,
        now: DateTime<Utc>,
    ) -> Result<Vec<Uuid>> {
        self.write(|queries| queries.sweep_stale_connect_links(stale_at_or_before, now))
    }

    fn end_ended(&self, now: DateTime<Utc>) -> Result<Vec<Uuid>> {
        self.write(|queries| queries.end_sandbox_connect_links(now))
    }
}

impl StoreLinkRecords {
    fn read<T>(&self, query: impl FnMut(&mut dyn Queries) -> Result<T>) -> Result<T> {
        self.run(true, query)
    }

    fn write<T>(&self, query: impl FnMut(&mut dyn Queries) -> Result<T>) -> Result<T> {
        self.run(false, query)
    }

    fn run<T>(
        &self,
        read: bool,
        mut query: impl FnMut(&mut dyn Queries) -> Result<T>,
    ) -> Result<T> {
        let mut value = None;
        let mut callback = |queries: &mut dyn Queries| {
            value = Some(query(queries)?);
            Ok(())
        };
        if read {
            self.store.read(&mut Callback(&mut callback))?;
        } else {
            self.store.autocommit(&mut Callback(&mut callback))?;
        }
        value.ok_or_else(|| Error::internal(MissingRecordResult))
    }
}

#[derive(Debug, thiserror::Error)]
#[error("[mkc-api/connect/link] store returned without a query result")]
struct MissingRecordResult;

impl State {
    pub(super) async fn query<T: Send + 'static>(
        &self,
        context: &'static str,
        query: impl FnOnce(&dyn LinkRecords) -> Result<T> + Send + 'static,
    ) -> Result<T> {
        let records = self.records.clone();
        spawn_blocking(move || query(records.as_ref()))
            .await
            .context(context)?
    }
}
