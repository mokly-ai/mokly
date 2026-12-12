//! Loopback upgrade fixture for listener tests with custom timings.

use std::net::SocketAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicI64, Ordering};
use std::time::Duration;

use axum::Router;
use axum::extract::{Request, State};
use axum::routing::get;
use chrono::TimeDelta;
use mkc_api::connect::link::{
    ConnectLinkListener, LinkListener, LinkListenerOptions, LinkTimings, RunnerHandler, open,
};
use mkc_api::connect::service::ConnectApi;
use mkc_api::connect::views::LinkGrant;
use mkc_auth::runtime::RuntimeMock;
use mkc_session_host::replica_client::HyperReplicaScreenClient;
use mokly_link::host::LinkHost;
use mokly_link::machine::{DialError, LinkMachine, Machine, StatusBoard};
use mokly_link::socket::Socket;
use tokio::net::TcpListener;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::fixture::{EXCHANGE_PATH, Harness, LINK_PATH, PEER, now};
use crate::machine_fixture::{Peer, guarded, serve_machine, target};
use crate::record_fixture::body_of;

pub(super) const REPLICA: Uuid = Uuid::from_u128(100);
pub(super) const OTHER_REPLICA: Uuid = Uuid::from_u128(101);

pub(super) struct Server {
    address: SocketAddr,
    pub(super) listener: Arc<dyn LinkListener>,
    pub(super) internal_address: SocketAddr,
    pub(super) internal: AbortOnDropHandle<()>,
    _serving: AbortOnDropHandle<()>,
}

impl Server {
    pub(super) async fn start(
        database: &Harness,
        replica: Uuid,
        runner: Option<Arc<dyn RunnerHandler>>,
    ) -> Self {
        let bound = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = bound.local_addr().unwrap();
        let counter = AtomicI64::new(0);
        let runtime = Unimock::new(
            RuntimeMock::now
                .each_call(matching!())
                .answers_arc(Arc::new(move |_| {
                    now()
                        + TimeDelta::minutes(1)
                        + TimeDelta::microseconds(counter.fetch_add(1, Ordering::SeqCst))
                })),
        );
        let listener: Arc<dyn LinkListener> = Arc::new(ConnectLinkListener::from_store(
            database.store(),
            Arc::new(runtime),
            replica,
            Arc::new(LinkHost),
            Arc::new(HyperReplicaScreenClient::default()),
            LinkListenerOptions {
                timings: LinkTimings {
                    check: Duration::from_millis(100),
                    retry: Duration::from_millis(100),
                    ..LinkTimings::default()
                },
                links_per_process: 8,
            },
            runner,
        ));
        let internal = listener
            .bind_internal("127.0.0.1:0".parse().unwrap())
            .await
            .unwrap();
        let internal_address = internal.address;
        let internal = AbortOnDropHandle::new(tokio::spawn(internal.serve));
        let router = Router::new()
            .route(
                LINK_PATH,
                get(
                    |State(listener): State<Arc<dyn LinkListener>>, request: Request| async move {
                        open(listener.as_ref(), request).await
                    },
                ),
            )
            .with_state(listener.clone());
        let serving = AbortOnDropHandle::new(tokio::spawn(async move {
            axum::serve(bound, router).await.unwrap();
        }));
        Self {
            address,
            listener,
            internal_address,
            internal,
            _serving: serving,
        }
    }

    pub(super) fn exchange(&self, database: &Harness, sandbox: Uuid, sequence: u128) -> LinkGrant {
        let code = database.start(sandbox, sequence);
        let mut service = database.service(sequence, now());
        service.api_origin = format!("http://{}", self.address);
        service
            .exchange(
                &serde_json::to_vec(&body_of(sandbox, &code.code)).unwrap(),
                PEER,
            )
            .unwrap()
    }

    pub(super) async fn dial(&self, grant: &LinkGrant) -> Result<Box<dyn Socket>, DialError> {
        let endpoint = format!("http://{}{EXCHANGE_PATH}", self.address);
        let replica_grant = LinkGrant {
            link_url: format!("ws://{}{LINK_PATH}", self.address),
            link_token: grant.link_token.clone(),
            host_origin: grant.host_origin.clone(),
            viewer_url: grant.viewer_url.clone(),
        };
        guarded(LinkMachine.dial(&target(&endpoint, &replica_grant))).await
    }

    pub(super) async fn connect(&self, grant: &LinkGrant, board: StatusBoard) -> Peer {
        serve_machine(self.dial(grant).await.unwrap(), board)
    }
}
