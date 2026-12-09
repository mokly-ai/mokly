//! A closed socket counts toward capacity until its claim release finishes.

#![allow(clippy::unwrap_used)]

use std::io;
use std::sync::Arc;

use axum::http::StatusCode;
use futures_util::{SinkExt, StreamExt};
use mkc_store_interface::connect_socket::TokenLink;
use mkc_store_interface::error::Error;
use mokly_link::host::{ChannelError, HostConnection, HostLinkMock, HostMock};
use mokly_link::socket::{Close, CloseCode, LinkEnd, Message};
use tokio::sync::Notify;
use tokio_util::sync::CancellationToken;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{
    LINK, PROJECT, REPLICA, SANDBOX, address, claim, guarded, now, state,
};
use super::admission_tests::PendingUpgrade;
use super::{ConnectLinkListener, LinkListener, UpgradeError};

const MACHINE_CLOSE: Close = Close {
    code: CloseCode::NORMAL,
    reason: String::new(),
};

#[tokio::test(start_paused = true)]
async fn upgrade_refuses_until_the_closed_socket_releases_its_claim() {
    let claimed = Arc::new(Notify::new());
    let socket_claimed = claimed.clone();
    let attempted = Arc::new(Notify::new());
    let release_attempted = attempted.clone();
    let allow_release = CancellationToken::new();
    let release_allowed = allow_release.clone();
    let records = Unimock::new((
        LinkRecordsMock::find_token
            .each_call(matching!(_))
            .answers(&|_, _| {
                Ok(Some(TokenLink {
                    link_id: LINK,
                    sandbox_id: SANDBOX,
                    project_id: PROJECT,
                    branch: "main".into(),
                    replaced: false,
                    ended: false,
                }))
            }),
        LinkRecordsMock::claim
            .some_call(matching!((&LINK, &REPLICA, actual, _) if *actual == address()))
            .answers_arc(Arc::new(move |_, _, _, _, _| {
                socket_claimed.notify_one();
                Ok(Some(now()))
            })),
        LinkRecordsMock::release
            .each_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, owned, _, _| {
                assert_eq!(owned, claim());
                if release_allowed.is_cancelled() {
                    return Ok(true);
                }
                release_attempted.notify_one();
                Err(Error::internal(io::Error::other("claim release is held")))
            })),
    ));
    let host = Unimock::new(
        HostMock::connect
            .some_call(matching!(_))
            .answers(&|_, mut socket| {
                Box::pin(async move {
                    let link = Arc::new(Unimock::new(
                        HostLinkMock::open_status
                            .each_call(matching!())
                            .answers(&|_| Box::pin(async { Err(ChannelError::Closed) })),
                    ));
                    let ended = Box::pin(async move {
                        assert_eq!(
                            socket.next().await,
                            Some(Ok(Message::Close(Some(MACHINE_CLOSE))))
                        );
                        LinkEnd::PeerClosed(MACHINE_CLOSE)
                    });
                    Ok(HostConnection { link, ended })
                })
            }),
    );
    let mut state = state(records);
    state.host = Arc::new(host);
    let listener = ConnectLinkListener {
        state: Arc::new(state),
    };

    let (first, request) = PendingUpgrade::start().await;
    let response = guarded(listener.upgrade(request)).await.unwrap();
    let mut machine = first.connect(response).await;
    guarded(claimed.notified()).await;
    guarded(machine.send(Message::Close(Some(MACHINE_CLOSE))))
        .await
        .unwrap();
    guarded(attempted.notified()).await;

    let (_second, request) = PendingUpgrade::start().await;
    let second = guarded(listener.upgrade(request))
        .await
        .map(|response| response.status());
    assert!(
        matches!(second, Err(UpgradeError::Unavailable)),
        "the closed socket must count while its claim release is pending: {second:?}"
    );

    allow_release.cancel();
    listener.state.tasks.close();
    guarded(listener.state.tasks.wait()).await;
    let (third, request) = PendingUpgrade::start().await;
    let result = guarded(listener.upgrade(request))
        .await
        .map(|response| response.status());
    assert!(
        matches!(result, Ok(StatusCode::SWITCHING_PROTOCOLS)),
        "{result:?}"
    );
    third.fail().await;
    guarded(listener.state.tasks.wait()).await;
}
