//! The upgrade counts sockets and takes shutdown tokens before the response.

#![allow(clippy::unwrap_used)]

use std::convert::Infallible;
use std::future::pending;
use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};

use axum::body::Body;
use axum::extract::Request;
use axum::http::StatusCode;
use axum::http::header::{AUTHORIZATION, HeaderValue};
use axum::response::Response;
use futures_util::poll;
use hyper::server::conn::http1;
use hyper::service::service_fn;
use hyper_util::rt::TokioIo;
use mkc_store_interface::connect_socket::TokenLink;
use mokly_link::socket::{self, Socket};
use tokio::io::{AsyncBufReadExt, AsyncWriteExt, BufReader, DuplexStream, duplex};
use tokio::sync::oneshot;
use tokio_util::task::AbortOnDropHandle;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, PROJECT, REPLICA, SANDBOX, guarded, replica_clients};
use super::{ConnectLinkListener, LinkListener, LinkListenerOptions, UpgradeError};

fn listener(cap: usize) -> (ConnectLinkListener, Arc<AtomicUsize>) {
    let lookups = Arc::new(AtomicUsize::new(0));
    let count = lookups.clone();
    let records = Unimock::new(
        LinkRecordsMock::find_token
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, hash| {
                count.fetch_add(1, Ordering::SeqCst);
                if hash == "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae" {
                    return Ok(None);
                }
                Ok(Some(TokenLink {
                    link_id: LINK,
                    sandbox_id: SANDBOX,
                    project_id: PROJECT,
                    branch: "main".into(),
                    replaced: false,
                    ended: false,
                }))
            })),
    );
    let listener = ConnectLinkListener::new(
        Arc::new(records),
        Arc::new(Unimock::new(())),
        REPLICA,
        Arc::new(Unimock::new(())),
        replica_clients(),
        LinkListenerOptions {
            timings: Default::default(),
            links_per_process: cap,
        },
        None,
    );
    (listener, lookups)
}

/// Holds the HTTP connection before the 101 is written to the peer.
pub(super) struct PendingUpgrade {
    client: DuplexStream,
    server: AbortOnDropHandle<Result<(), hyper::Error>>,
    respond: oneshot::Sender<Response>,
}

impl PendingUpgrade {
    /// Send a valid upgrade request through an in-memory connection.
    pub(super) async fn start() -> (Self, Request) {
        let (mut client, server) = duplex(1024);
        let (request, received) = oneshot::channel();
        let (respond, response) = oneshot::channel();
        let exchange = Mutex::new(Some((request, response)));
        let route = service_fn(move |incoming: hyper::Request<hyper::body::Incoming>| {
            let (request, response) = exchange.lock().unwrap().take().unwrap();
            request.send(incoming.map(Body::new)).unwrap();
            async move {
                match response.await {
                    Ok(response) => Ok::<_, Infallible>(response),
                    Err(_) => pending().await,
                }
            }
        });
        let server = AbortOnDropHandle::new(tokio::spawn(
            http1::Builder::new()
                .serve_connection(TokioIo::new(server), route)
                .with_upgrades(),
        ));
        client
            .write_all(
                concat!(
                    "GET /v1/connect/link HTTP/1.1\r\n",
                    "host: localhost\r\n",
                    "connection: Upgrade\r\n",
                    "upgrade: websocket\r\n",
                    "sec-websocket-version: 13\r\n",
                    "sec-websocket-key: dGhlIHNhbXBsZSBub25jZQ==\r\n",
                    "authorization: Bearer test\r\n\r\n",
                )
                .as_bytes(),
            )
            .await
            .unwrap();
        let request = guarded(received).await.unwrap();
        (
            Self {
                client,
                server,
                respond,
            },
            request,
        )
    }

    /// Write the response and take over the client stream after the 101.
    pub(super) async fn connect(self, response: Response) -> Box<dyn Socket> {
        let Self {
            client,
            server,
            respond,
        } = self;
        respond.send(response).unwrap();
        let mut client = BufReader::new(client);
        let mut line = String::new();
        guarded(client.read_line(&mut line)).await.unwrap();
        assert!(line.starts_with("HTTP/1.1 101 "), "{line:?}");
        while line != "\r\n" {
            line.clear();
            assert!(guarded(client.read_line(&mut line)).await.unwrap() > 0);
        }
        guarded(server).await.unwrap().unwrap();
        socket::client(client)
    }

    /// End the HTTP connection before sending a response.
    pub(super) async fn fail(self) {
        let Self {
            client: _client,
            server,
            respond: _respond,
        } = self;
        server.abort();
        assert!(guarded(server).await.unwrap_err().is_cancelled());
    }
}

#[tokio::test(start_paused = true)]
async fn upgrade_refuses_at_capacity_before_the_first_101_is_written() {
    let (listener, lookups) = listener(1);
    let (_first, request) = PendingUpgrade::start().await;
    assert_eq!(
        listener.upgrade(request).await.unwrap().status(),
        StatusCode::SWITCHING_PROTOCOLS
    );
    let (_refused, mut request) = PendingUpgrade::start().await;
    request
        .headers_mut()
        .insert(AUTHORIZATION, HeaderValue::from_static("Bearer foo"));
    let result = listener.upgrade(request).await;
    assert!(
        matches!(result, Err(UpgradeError::Unavailable)),
        "{result:?}"
    );
    assert_eq!(lookups.load(Ordering::SeqCst), 1);
    let (_second, request) = PendingUpgrade::start().await;
    let response = listener.upgrade(request).await;
    assert!(
        matches!(response, Err(UpgradeError::Unavailable)),
        "{response:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn upgrade_slot_is_reusable_after_the_http_upgrade_fails() {
    let (listener, _) = listener(1);
    let (first, request) = PendingUpgrade::start().await;
    assert_eq!(
        listener.upgrade(request).await.unwrap().status(),
        StatusCode::SWITCHING_PROTOCOLS
    );
    listener.state.tasks.close();
    first.fail().await;
    guarded(listener.state.tasks.wait()).await;

    let (_second, request) = PendingUpgrade::start().await;
    let response = listener
        .upgrade(request)
        .await
        .map(|response| response.status());
    assert!(
        matches!(response, Ok(StatusCode::SWITCHING_PROTOCOLS)),
        "the failed upgrade must release capacity: {response:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn concurrent_upgrades_compete_for_the_one_remaining_slot() {
    let (listener, _) = listener(2);
    let (_first, request) = PendingUpgrade::start().await;
    assert_eq!(
        listener.upgrade(request).await.unwrap().status(),
        StatusCode::SWITCHING_PROTOCOLS
    );
    let (_second, second) = PendingUpgrade::start().await;
    let (_third, third) = PendingUpgrade::start().await;

    let (left, right) = tokio::join!(listener.upgrade(second), listener.upgrade(third));
    let outcomes = (left.map(|r| r.status()), right.map(|r| r.status()));
    assert!(
        matches!(
            outcomes,
            (
                Ok(StatusCode::SWITCHING_PROTOCOLS),
                Err(UpgradeError::Unavailable)
            ) | (
                Err(UpgradeError::Unavailable),
                Ok(StatusCode::SWITCHING_PROTOCOLS)
            )
        ),
        "{outcomes:?}"
    );
}

#[tokio::test(start_paused = true)]
async fn shutdown_waits_for_an_admitted_upgrade_before_the_101_is_written() {
    let (listener, _) = listener(1);
    let (first, request) = PendingUpgrade::start().await;
    assert_eq!(
        listener.upgrade(request).await.unwrap().status(),
        StatusCode::SWITCHING_PROTOCOLS
    );

    let mut shutdown = pin!(listener.shut_down());
    assert!(
        poll!(shutdown.as_mut()).is_pending(),
        "shutdown returned while the upgrade was pending"
    );
    let mut events = vec!["shutdown is waiting"];
    first.fail().await;
    events.push("upgrade connection released");
    shutdown.await;
    events.push("shutdown completed");
    assert_eq!(
        events,
        [
            "shutdown is waiting",
            "upgrade connection released",
            "shutdown completed"
        ]
    );
}
