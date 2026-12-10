//! Machine peers and link state waits shared by the connect integration tests.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::Request;
use axum::http::{HeaderMap, Method, Uri};
use futures_util::future::BoxFuture;
use mkc_api::connect::views::LinkGrant;
use mkc_store_interface::connect_link::LinkState;
use mkc_store_interface::store::Callback;
use mokly_link::channel::{LinkBody, RunnerChannel};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine, MachineHandler, StatusBoard};
use mokly_link::socket::{Close, CloseCode, LinkEnd, Socket};
use mokly_link::wire::Branch;
use mokly_link::wire::exchange::{DialTarget, ExchangeAnswer, ExchangeEndpoint};
use mokly_link::wire::status::ServeState;
use tokio::sync::mpsc;
use tokio::task::yield_now;
use tokio::time;
use tokio_util::task::AbortOnDropHandle;
use uuid::Uuid;

use super::fixture::Harness;

/// Guard for connect integration test waits.
pub(super) const GUARD: Duration = Duration::from_secs(10);

/// Validate a fixture grant before giving its target to the machine.
pub(super) fn target(endpoint: &str, grant: &LinkGrant) -> DialTarget {
    let endpoint = ExchangeEndpoint::new(endpoint).unwrap();
    let wire = serde_json::to_vec(grant).unwrap();
    ExchangeAnswer::parse(&wire, &endpoint).unwrap().target
}

/// Start the machine's HTTP/2 server on a validated WebSocket.
pub(super) fn serve_machine(socket: Box<dyn Socket>, board: StatusBoard) -> Peer {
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

/// The machine task and its channels for observing host requests.
pub(super) struct Peer {
    /// Requests a normal close from the machine.
    pub(super) closer: LinkCloser,
    /// Reports how the link ended.
    pub(super) task: AbortOnDropHandle<LinkEnd>,
    /// Captures the screen requests that the machine receives.
    pub(super) screen: mpsc::UnboundedReceiver<SeenScreenRequest>,
    /// Captures the runner channels that the host opens.
    pub(super) runners: mpsc::UnboundedReceiver<RunnerChannel>,
}

impl Peer {
    /// Wait for the machine to receive the given close from the host.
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

/// HTTP request parts recorded by the machine's screen handler.
pub(super) struct SeenScreenRequest {
    /// Request method.
    pub(super) method: Method,
    /// Request target.
    pub(super) uri: Uri,
    /// Request headers.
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

/// Create starting machine status with the given checkout branch.
pub(super) fn board(branch: &str) -> StatusBoard {
    StatusBoard::new(ServeState::Starting, Some(Branch::new(branch).unwrap()))
}

/// Stop the test if an operation hangs.
pub(super) async fn guarded<T>(future: impl Future<Output = T>) -> T {
    time::timeout(GUARD, future).await.unwrap()
}

/// Wait until Postgres reports the expected state for the sandbox's link.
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
