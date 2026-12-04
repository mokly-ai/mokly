//! Test-only upgrade route, machine probes and real database state waits.

use std::future::Future;
use std::net::SocketAddr;
use std::sync::Arc;
use std::sync::atomic::{AtomicI64, Ordering};
use std::time::Duration;

use axum::Router;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, Method, StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use chrono::TimeDelta;
use futures_util::future::BoxFuture;
use mkc_api::connect::link::{
    ConnectLinkListener, HyperReplicaScreenClient, LinkListener, LinkListenerOptions, LinkTimings,
    RunnerHandler, UpgradeError,
};
use mkc_api::connect::service::ConnectApi;
use mkc_api::connect::views::LinkGrant;
use mkc_api::error::ApiError;
use mkc_auth::runtime::RuntimeMock;
use mkc_store_interface::connect_link::LinkState;
use mkc_store_interface::store::Callback;
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::host::LinkHost;
use mokly_link::machine::{
    DialError, LinkCloser, LinkMachine, Machine, MachineHandler, StatusBoard,
};
use mokly_link::socket::{Close, CloseCode, LinkEnd, Socket};
use mokly_link::wire::Branch;
use mokly_link::wire::exchange::{DialTarget, ExchangeAnswer, ExchangeEndpoint};
use mokly_link::wire::status::ServeState;
use rpc_error::RpcError;
use serde_json::json;
use tokio::net::TcpListener;
use tokio::sync::mpsc;
use tokio::task::yield_now;
use tokio::time;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use crate::fixture::{Harness, PEER, body, now};

pub(super) const REPLICA: Uuid = Uuid::from_u128(100);
pub(super) const OTHER_REPLICA: Uuid = Uuid::from_u128(101);
pub(super) const LINK_PATH: &str = "/v1/connect/link";
/// Guard for listener integration test waits.
pub(super) const GUARD: Duration = Duration::from_secs(10);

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
        Self::start_with_capacity(database, replica, runner, 8).await
    }

    pub(super) async fn start_with_capacity(
        database: &Harness,
        replica: Uuid,
        runner: Option<Arc<dyn RunnerHandler>>,
        links_per_process: usize,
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
                links_per_process,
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
            .route(LINK_PATH, get(upgrade))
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
            .exchange(&serde_json::to_vec(&body(&code.code)).unwrap(), PEER)
            .unwrap()
    }

    pub(super) async fn dial(&self, grant: &LinkGrant) -> Result<Box<dyn Socket>, DialError> {
        let target = self.target(grant);
        guarded(LinkMachine.dial(&target)).await
    }

    pub(super) async fn connect(&self, grant: &LinkGrant, board: StatusBoard) -> Peer {
        let socket = self.dial(grant).await.unwrap();
        let (requests, screen) = mpsc::unbounded_channel();
        let (channels, runners) = mpsc::unbounded_channel();
        let handler = Arc::new(Probe { requests, channels });
        let closer = LinkCloser::new();
        let task = AbortOnDropHandle::new(tokio::spawn(LinkMachine.serve(
            socket,
            handler,
            board,
            closer.clone(),
        )));
        Peer {
            closer,
            task,
            screen,
            runners,
        }
    }

    fn target(&self, grant: &LinkGrant) -> DialTarget {
        let endpoint =
            ExchangeEndpoint::new(&format!("http://{}/v1/connect/exchange", self.address)).unwrap();
        let encoded = json!({
            "linkToken": grant.link_token,
            "linkUrl": format!("ws://{}{LINK_PATH}", self.address),
            "hostOrigin": grant.host_origin,
            "viewerUrl": grant.viewer_url,
        });
        ExchangeAnswer::parse(encoded.to_string().as_bytes(), &endpoint)
            .unwrap()
            .target
    }
}

async fn upgrade(State(listener): State<Arc<dyn LinkListener>>, request: Request) -> Response {
    match listener.upgrade(request).await {
        Ok(response) => response,
        Err(UpgradeError::InvalidRequest) => StatusCode::BAD_REQUEST.into_response(),
        Err(UpgradeError::TokenRefused) => StatusCode::UNAUTHORIZED.into_response(),
        Err(UpgradeError::Unavailable) => RpcError::from(ApiError::Unavailable).into_response(),
        Err(UpgradeError::Internal(_)) => StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    }
}

pub(super) struct Peer {
    pub(super) closer: LinkCloser,
    pub(super) task: AbortOnDropHandle<LinkEnd>,
    pub(super) screen: mpsc::UnboundedReceiver<SeenScreenRequest>,
    pub(super) runners: mpsc::UnboundedReceiver<RunnerChannel>,
}

impl Peer {
    pub(super) async fn expect_peer_close(self, code: CloseCode, reason: &str, scenario: &str) {
        assert_eq!(
            guarded(self.task).await.unwrap(),
            LinkEnd::PeerClosed(Close {
                code,
                reason: reason.into()
            }),
            "{scenario}"
        );
    }
}

pub(super) struct SeenScreenRequest {
    pub(super) method: Method,
    pub(super) uri: Uri,
    pub(super) headers: HeaderMap,
}

struct Probe {
    requests: mpsc::UnboundedSender<SeenScreenRequest>,
    channels: mpsc::UnboundedSender<RunnerChannel>,
}

impl MachineHandler for Probe {
    fn screen(
        &self,
        request: Request<LinkBody>,
    ) -> BoxFuture<'static, axum::http::Response<LinkBody>> {
        let (parts, body) = request.into_parts();
        let _ = self.requests.send(SeenScreenRequest {
            method: parts.method,
            uri: parts.uri,
            headers: parts.headers,
        });
        Box::pin(async move { axum::http::Response::new(body) })
    }

    fn runner(&self, channel: RunnerChannel) {
        let _ = self.channels.send(channel);
    }
}

pub(super) fn board(branch: &str) -> StatusBoard {
    StatusBoard::new(ServeState::Starting, Some(Branch::new(branch).unwrap()))
}

pub(super) async fn guarded<T>(future: impl Future<Output = T>) -> T {
    time::timeout(GUARD, future).await.unwrap()
}

pub(super) async fn wait_link(
    database: &Harness,
    sandbox: Uuid,
    description: &str,
    condition: impl Fn(&LinkState) -> bool,
) -> LinkState {
    let store = database.store();
    let mut last = None;
    let matched = time::timeout(GUARD, async {
        loop {
            store
                .read(&mut Callback(&mut |queries| {
                    last = queries.connect_link_state(sandbox)?;
                    Ok(())
                }))
                .unwrap();
            if last.as_ref().is_some_and(&condition) {
                break;
            }
            yield_now().await;
        }
    })
    .await;
    assert!(
        matched.is_ok(),
        "expected {description}, last link state: {last:?}"
    );
    last.unwrap()
}
