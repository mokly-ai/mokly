//! Fixed identities, mock dependencies and a paused-clock hang guard.

#![allow(clippy::unwrap_used)]

use std::future::Future;
use std::net::{Ipv4Addr, SocketAddr};
use std::sync::Arc;
use std::time::Duration;

use chrono::{DateTime, Utc};
use http_body_util::{BodyExt, Empty};
use mkc_auth::runtime::RuntimeMock;
use mkc_domain::ids::ProjectId;
use mkc_store_interface::connect_socket::SocketClaim;
use mokly_link::channel::LinkBody;
use tokio::time;
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::handshake::ReplicaClients;
use super::records::LinkRecords;
use super::registry::Registry;
use super::{HeldLink, LinkTimings, State};

pub(super) const REPLICA: Uuid = Uuid::from_u128(1);
pub(super) const LINK: Uuid = Uuid::from_u128(2);
pub(super) const SANDBOX: Uuid = Uuid::from_u128(3);
pub(super) const PROJECT: ProjectId = ProjectId(Uuid::from_u128(4));

pub(super) fn address() -> SocketAddr {
    SocketAddr::from((Ipv4Addr::LOCALHOST, 1234))
}

pub(super) fn empty_body() -> LinkBody {
    Empty::new().map_err(|never| match never {}).boxed_unsync()
}

pub(super) fn now() -> DateTime<Utc> {
    "2026-12-04T12:00:00Z".parse().unwrap()
}

pub(super) fn held() -> HeldLink {
    HeldLink {
        link_id: LINK,
        sandbox_id: SANDBOX,
        project_id: PROJECT,
        branch: "main".into(),
    }
}

pub(super) fn claim() -> SocketClaim {
    SocketClaim {
        link_id: LINK,
        replica_id: REPLICA,
        since: now(),
    }
}

pub(super) fn state(records: impl LinkRecords + 'static) -> State {
    State {
        records: Arc::new(records),
        runtime: Arc::new(
            Unimock::new(RuntimeMock::now.each_call(matching!()).returns(now()))
                .no_verify_in_drop(),
        ),
        replica_id: REPLICA,
        address: address().into(),
        host: Arc::new(Unimock::new(())),
        replica_client: Arc::new(Unimock::new(())),
        replica_diff_client: Arc::new(Unimock::new(())),
        runner: None,
        registry: Arc::new(Registry::new(1)),
        tasks: TaskTracker::new(),
        stopping: CancellationToken::new(),
        timings: LinkTimings::default(),
    }
}

pub(super) fn replica_clients() -> ReplicaClients {
    ReplicaClients {
        screen: Arc::new(Unimock::new(())),
        diff: Arc::new(Unimock::new(())),
    }
}

pub(super) async fn guarded<T>(future: impl Future<Output = T>) -> T {
    time::timeout(Duration::from_secs(10), future)
        .await
        .unwrap()
}
