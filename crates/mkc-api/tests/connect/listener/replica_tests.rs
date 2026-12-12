//! Screen traffic follows a link to the replica that holds it after restart.

use axum::http::{Method, Request, StatusCode};
use bytes::Bytes;
use futures_util::stream;
use http_body::Frame;
use http_body_util::{BodyExt, Empty, StreamBody};
use mkc_session_host::error::ScreenError;
use mkc_session_host::replica_client::{HyperReplicaScreenClient, ReplicaScreenClient};
use mkc_session_host::screen_request::ScreenRequest;
use mokly_link::socket::CloseCode;
use tokio::net::TcpListener;
use tokio::sync::mpsc;
use uuid::Uuid;

use crate::fixture::Harness;
use crate::machine_fixture::{Peer, board, guarded, wait_link};

use super::fixture::{OTHER_REPLICA, REPLICA, Server};

const SANDBOX: Uuid = Uuid::from_u128(61);
const LINK: Uuid = Uuid::from_u128(62);
const RESTARTED: Uuid = Uuid::from_u128(102);

#[tokio::test]
async fn connect_screen_gets_the_machine_405_from_either_replica() {
    let database = Harness::new().unwrap();
    let owner = Server::start(&database, REPLICA, None).await;
    let remote = Server::start(&database, OTHER_REPLICA, None).await;
    let grant = owner.exchange(&database, SANDBOX, LINK.as_u128());
    let mut peer = owner.connect(&grant, board("topic/owner")).await;
    wait_link(
        &database,
        SANDBOX,
        "link online with machine status",
        |row| {
            row.online
                && row.replica_id == Some(REPLICA)
                && row.checkout_branch.as_deref() == Some("topic/owner")
        },
    )
    .await;

    let request = |method| {
        let body = Empty::new().map_err(|never| match never {}).boxed_unsync();
        ScreenRequest::new(
            Request::builder()
                .method(method)
                .uri("/screen?view=main")
                .body(body)
                .unwrap(),
        )
        .unwrap()
    };
    let local = guarded(owner.listener.screen(LINK, request(Method::CONNECT))).await;
    assert_eq!(
        local.as_ref().map(|response| response.status()),
        Ok(StatusCode::METHOD_NOT_ALLOWED),
        "CONNECT on the holding replica"
    );
    let forwarded = guarded(remote.listener.screen(LINK, request(Method::CONNECT))).await;
    assert_eq!(
        forwarded.as_ref().map(|response| response.status()),
        Ok(StatusCode::METHOD_NOT_ALLOWED),
        "CONNECT from the other replica"
    );
    let head = guarded(remote.listener.screen(LINK, request(Method::HEAD))).await;
    assert_eq!(
        head.as_ref().map(|response| response.status()),
        Ok(StatusCode::OK)
    );
    assert_eq!(
        guarded(peer.screen.recv()).await.unwrap().method,
        Method::HEAD
    );

    guarded(remote.listener.shut_down()).await;
    guarded(owner.listener.shut_down()).await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "owner replica shut down")
        .await;
}

#[tokio::test]
async fn screen_traffic_follows_the_machine_to_another_replica_after_restart() {
    let database = Harness::new().unwrap();
    let first = Server::start(&database, REPLICA, None).await;
    let second = Server::start(&database, OTHER_REPLICA, None).await;
    assert_ne!(first.internal_address.port(), 0);
    assert_ne!(first.internal_address, second.internal_address);
    let grant = first.exchange(&database, SANDBOX, LINK.as_u128());
    let mut peer = first.connect(&grant, board("topic/first")).await;
    wait_link(
        &database,
        SANDBOX,
        "link online on the first replica",
        |row| row.online && row.replica_id == Some(REPLICA),
    )
    .await;
    check_screen(&second, &mut peer).await;

    guarded(first.listener.shut_down()).await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "first replica shut down")
        .await;
    assert_eq!(
        database
            .current_link(SANDBOX)
            .map(|row| (row.link_id, row.online, row.replica_id)),
        Some((LINK, false, None))
    );
    guarded(first.internal).await.unwrap();

    let mut peer = second.connect(&grant, board("topic/second")).await;
    wait_link(
        &database,
        SANDBOX,
        "same link online on the second replica",
        |row| row.online && row.link_id == LINK && row.replica_id == Some(OTHER_REPLICA),
    )
    .await;
    let restarted = Server::start(&database, RESTARTED, None).await;
    check_screen(&restarted, &mut peer).await;
    guarded(restarted.listener.shut_down()).await;
    guarded(second.listener.shut_down()).await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "second replica shut down")
        .await;
}

async fn check_screen(source: &Server, peer: &mut Peer) {
    let (send, chunks) = mpsc::unbounded_channel();
    let body = StreamBody::new(stream::unfold(chunks, |mut chunks| async {
        chunks
            .recv()
            .await
            .map(|bytes| (Ok(Frame::data(bytes)), chunks))
    }))
    .boxed_unsync();
    let request = Request::get("/screen/a%2Fb//%2E%2e?k=%2b+%25")
        .header("accept-encoding", "br")
        .header("accept-encoding", "gzip")
        .header("if-none-match", "\"first\"")
        .header("origin", "https://reader.test")
        .header("x-mokly-render-token", "render")
        .header("authorization", "Bearer reader")
        .header("cookie", "session=reader")
        .header("te", "trailers")
        .header("x-private", "reader")
        .body(body)
        .unwrap();
    send.send(Bytes::from_static(b"first")).unwrap();
    let result = guarded(
        source
            .listener
            .screen(LINK, ScreenRequest::new(request).unwrap()),
    )
    .await;
    assert_eq!(
        result.as_ref().map(|response| response.status()),
        Ok(StatusCode::OK)
    );
    let seen = guarded(peer.screen.recv()).await.unwrap();
    assert_eq!(seen.method, Method::GET);
    assert_eq!(seen.uri, "http://serve/screen/a%2Fb//%2E%2e?k=%2b+%25");
    let mut names = seen
        .headers
        .keys()
        .map(|name| name.as_str())
        .collect::<Vec<_>>();
    names.sort_unstable();
    assert_eq!(
        names,
        [
            "accept-encoding",
            "if-none-match",
            "origin",
            "x-mokly-render-token"
        ]
    );
    assert_eq!(
        seen.headers
            .get_all("accept-encoding")
            .iter()
            .collect::<Vec<_>>(),
        ["br", "gzip"]
    );
    assert_eq!(seen.headers["if-none-match"], "\"first\"");
    assert_eq!(seen.headers["origin"], "https://reader.test");
    assert_eq!(seen.headers["x-mokly-render-token"], "render");
    let mut response = result.unwrap().into_body();
    let first = guarded(response.frame())
        .await
        .unwrap()
        .unwrap()
        .into_data()
        .unwrap();
    assert_eq!(first, "first");
    send.send(Bytes::from_static(b" second")).unwrap();
    drop(send);
    assert_eq!(
        guarded(response.collect()).await.unwrap().to_bytes(),
        " second"
    );
}

#[tokio::test]
async fn replica_client_returns_unreachable_when_the_peer_drops_before_the_response() {
    let bound = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = bound.local_addr().unwrap();
    let sender = HyperReplicaScreenClient::default();
    let body = Empty::new().map_err(|never| match never {}).boxed_unsync();
    let request = ScreenRequest::new(Request::get("/screen").body(body).unwrap()).unwrap();
    let peer = async {
        let (_connection, _) = bound.accept().await.unwrap();
    };
    let (result, ()) =
        guarded(async { tokio::join!(sender.send(address, LINK, request), peer) }).await;
    assert_eq!(result.err(), Some(ScreenError::Unreachable));
}
