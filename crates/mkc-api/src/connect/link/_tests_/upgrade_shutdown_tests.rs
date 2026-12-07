//! Shutdown waits through token lookup and the late socket's close.

#![allow(clippy::unwrap_used)]

use std::pin::pin;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, mpsc};
use std::task::Poll;

use axum::http::StatusCode;
use futures_util::poll;
use mkc_store_interface::connect_socket::TokenLink;
use mokly_link::host::{Host, HostConnection, HostMock, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine, StatusBoard};
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::status::ServeState;
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, PROJECT, SANDBOX, guarded, state};
use super::admission_tests::PendingUpgrade;
use super::{ConnectLinkListener, LinkListener, UpgradeError};

#[tokio::test]
async fn upgrade_after_shutdown_wait_is_refused_without_token_lookup() {
    let lookups = Arc::new(AtomicUsize::new(0));
    let count = lookups.clone();
    let records = Unimock::new(
        LinkRecordsMock::find_token
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                count.fetch_add(1, Ordering::SeqCst);
                Ok(Some(TokenLink {
                    link_id: LINK,
                    sandbox_id: SANDBOX,
                    project_id: PROJECT,
                    branch: "main".into(),
                    replaced: false,
                    ended: false,
                }))
            })),
    )
    .no_verify_in_drop();
    let listener = ConnectLinkListener {
        state: Arc::new(state(records)),
    };
    guarded(listener.shut_down()).await;

    let (_pending, request) = PendingUpgrade::start().await;
    let result = listener.upgrade(request).await;
    assert!(
        matches!(result, Err(UpgradeError::Unavailable)),
        "{result:?}"
    );
    assert_eq!(lookups.load(Ordering::SeqCst), 0);
    assert!(listener.state.tasks.is_empty());
}

#[tokio::test]
async fn shutdown_waits_for_token_lookup_and_the_late_socket_close() {
    let started = Arc::new(Notify::new());
    let lookup_started = started.clone();
    let (release, blocked) = mpsc::channel();
    let blocked = Mutex::new(blocked);
    let records = Unimock::new(
        LinkRecordsMock::find_token
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, _| {
                lookup_started.notify_one();
                Ok(blocked.lock().unwrap().recv().ok().map(|()| TokenLink {
                    link_id: LINK,
                    sandbox_id: SANDBOX,
                    project_id: PROJECT,
                    branch: "main".into(),
                    replaced: false,
                    ended: false,
                }))
            })),
    );
    let finish_socket = CancellationToken::new();
    let socket_can_finish = finish_socket.clone();
    let mut state = state(records.clone());
    state.host = Arc::new(
        Unimock::new(
            HostMock::connect
                .some_call(matching!(_))
                .answers_arc(Arc::new(move |_, socket| {
                    let socket_can_finish = socket_can_finish.clone();
                    Box::pin(async move {
                        let HostConnection { link, ended } = LinkHost.connect(socket).await?;
                        let ended = Box::pin(async move {
                            let end = ended.await;
                            socket_can_finish.cancelled().await;
                            end
                        });
                        Ok(HostConnection { link, ended })
                    })
                })),
        )
        .no_verify_in_drop(),
    );
    let listener = ConnectLinkListener {
        state: Arc::new(state),
    };
    let (connection, request) = PendingUpgrade::start().await;
    let mut upgrade = listener.upgrade(request);
    assert!(poll!(upgrade.as_mut()).is_pending());
    guarded(started.notified()).await;

    let mut shutdown = pin!(listener.shut_down());
    assert_eq!(
        poll!(shutdown.as_mut()),
        Poll::Pending,
        "shutdown returned while token lookup was blocked"
    );
    release.send(()).unwrap();
    let response = guarded(upgrade).await.unwrap();
    assert_eq!(response.status(), StatusCode::SWITCHING_PROTOCOLS);
    assert!(poll!(shutdown.as_mut()).is_pending());

    let socket = connection.connect(response).await;
    let close = guarded(LinkMachine.serve(
        socket,
        Arc::new(Unimock::new(())),
        StatusBoard::new(ServeState::Starting, None),
        LinkCloser::new(),
    ))
    .await;
    assert_eq!(
        close,
        LinkEnd::PeerClosed(Close {
            code: CloseCode::GOING_AWAY,
            reason: String::new(),
        })
    );
    assert!(poll!(shutdown.as_mut()).is_pending());
    finish_socket.cancel();
    guarded(shutdown).await;
}
