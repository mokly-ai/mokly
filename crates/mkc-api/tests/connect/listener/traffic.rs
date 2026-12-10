//! Screen streaming, status recording and runner channel use on a live link.

use std::io;
use std::sync::Arc;

use axum::http::{Method, Request, StatusCode};
use bytes::Bytes;
use futures_util::future::BoxFuture;
use futures_util::{StreamExt, stream};
use http_body::Frame;
use http_body_util::{BodyExt, Empty, StreamBody};
use mkc_api::connect::link::{HeldLink, RunnerDiffError, RunnerDiffRequest, RunnerHandler};
use mkc_session_host::error::ScreenError;
use mkc_session_host::screen_request::ScreenRequest;
use mkc_store_interface::connect_link::{ServeSource, ServeState};
use mokly_link::channel::RunnerChannel;
use mokly_link::machine::StatusBoard;
use mokly_link::socket::{Close, CloseCode, LinkEnd};
use mokly_link::wire::{Branch, CliVersion, status};
use runner_protocol::files::reads::FileDiffOutcome;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::mpsc;
use tokio_util::io::StreamReader;
use uuid::Uuid;

use crate::fixture::{Harness, PROJECT, SANDBOX, time};
use crate::machine_fixture::{board, guarded, wait_link};
use crate::record_fixture::branch_of;

use super::fixture::{OTHER_REPLICA, REPLICA, Server};

const LINK: Uuid = Uuid::from_u128(20);
const RUNNER_LINK: Uuid = Uuid::from_u128(21);
const RUNNER_SANDBOX: Uuid = Uuid::from_u128(22);

pub(super) async fn check_traffic(database: &Harness) {
    let server = Server::start(database, REPLICA, None).await;
    let grant = server.exchange(database, SANDBOX, LINK.as_u128());
    let ready = StatusBoard::new(
        status::ServeState::Ready {
            source: status::ServeSource::Bundled,
            version: CliVersion::new("2.1.0").unwrap(),
        },
        Some(Branch::new("topic/shown").unwrap()),
    );
    let mut peer = server.connect(&grant, ready).await;
    let online = wait_link(database, SANDBOX, "online link and initial status", |row| {
        row.online && row.serve.is_some() && row.checkout_branch.as_deref() == Some("topic/shown")
    })
    .await;
    assert_eq!(
        (online.link_id, online.online, online.replica_id),
        (LINK, true, Some(REPLICA))
    );
    assert_eq!(
        online.serve,
        Some(ServeState::Ready {
            source: ServeSource::Bundled,
            version: "2.1.0".into()
        })
    );
    let empty = || Empty::new().map_err(|never| match never {}).boxed_unsync();
    let unknown = ScreenRequest::new(Request::new(empty())).unwrap();
    assert!(matches!(
        guarded(server.listener.screen(Uuid::nil(), unknown)).await,
        Err(ScreenError::Offline)
    ));
    let (upload, chunks) = mpsc::unbounded_channel();
    let body = stream::unfold(chunks, |mut chunks| async {
        chunks
            .recv()
            .await
            .map(|bytes| (Ok(Frame::data(bytes)), chunks))
    });
    let request = Request::post("/screen?mode=small")
        .header("cookie", "session=reader")
        .header("authorization", "Bearer reader")
        .header("forwarded", "for=192.0.2.10")
        .header("proxy-authorization", "Basic reader")
        .header("proxy-custom", "reader")
        .header("host", "reader.example")
        .header("connection", "upgrade, x-private")
        .header("x-private", "reader")
        .header("keep-alive", "timeout=5")
        .header("transfer-encoding", "chunked")
        .header("upgrade", "websocket")
        .header("te", "deflate")
        .header("x-screen-option", "test")
        .header("content-type", "application/json")
        .header("if-none-match", "\"cached\"")
        .body(StreamBody::new(body).boxed_unsync())
        .unwrap();
    upload.send(Bytes::from_static(b"first")).unwrap();
    let response = guarded(
        server
            .listener
            .screen(LINK, ScreenRequest::new(request).unwrap()),
    )
    .await
    .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let seen = guarded(peer.screen.recv()).await.unwrap();
    assert_eq!(seen.method, Method::POST);
    assert_eq!(seen.uri, "http://serve/screen?mode=small");
    assert_eq!(seen.headers["content-type"], "application/json");
    assert_eq!(seen.headers["if-none-match"], "\"cached\"");
    let forwarded: Vec<_> = [
        "cookie",
        "authorization",
        "forwarded",
        "proxy-authorization",
        "proxy-custom",
        "host",
        "connection",
        "x-private",
        "keep-alive",
        "transfer-encoding",
        "upgrade",
        "te",
        "x-screen-option",
    ]
    .into_iter()
    .filter(|name| seen.headers.contains_key(*name))
    .collect();
    assert_eq!(forwarded, Vec::<&str>::new(), "headers sent to the machine");

    let mut stream = StreamReader::new(
        response
            .into_body()
            .into_data_stream()
            .map(|chunk| chunk.map_err(io::Error::other)),
    );
    let mut first = [0; 5];
    guarded(stream.read_exact(&mut first)).await.unwrap();
    assert_eq!(&first, b"first");
    upload.send(Bytes::from_static(b" second")).unwrap();
    drop(upload);
    let mut second = Vec::new();
    guarded(stream.read_to_end(&mut second)).await.unwrap();
    assert_eq!(second, b" second");

    let trailers = Request::get("/screen")
        .header("connection", "TE")
        .header("te", "Trailers")
        .body(empty())
        .unwrap();
    let response = guarded(
        server
            .listener
            .screen(LINK, ScreenRequest::new(trailers).unwrap()),
    )
    .await
    .unwrap();
    assert_eq!(response.status(), StatusCode::OK);
    let seen = guarded(peer.screen.recv()).await.unwrap();
    assert_eq!(seen.headers.get("te"), None);
    assert_eq!(seen.headers.get("connection"), None);

    peer.closer.close();
    assert_eq!(
        guarded(peer.task).await.unwrap(),
        LinkEnd::Closed(Close {
            code: CloseCode::NORMAL,
            reason: String::new()
        })
    );
    assert!(matches!(
        peer.runners.try_recv(),
        Err(mpsc::error::TryRecvError::Empty | mpsc::error::TryRecvError::Disconnected)
    ));
    let offline = wait_link(
        database,
        SANDBOX,
        "offline link after normal close",
        |row| !row.online,
    )
    .await;
    let goodbye = wait_link(
        database,
        SANDBOX,
        "goodbye saved after normal close",
        |row| row.goodbye_at.is_some(),
    )
    .await;
    let mut writes = [offline.online_changed_at, goodbye.goodbye_at.unwrap()];
    writes.sort_unstable();
    assert_eq!(
        writes,
        [
            time("2026-12-04T12:01:00.000001Z"),
            time("2026-12-04T12:01:00.000002Z"),
        ]
    );
    assert_eq!(offline.replica_id, None);
    guarded(server.listener.shut_down()).await;

    check_runner(database).await;
}

struct RunnerProbe {
    opened: mpsc::UnboundedSender<HeldLink>,
    received: mpsc::UnboundedSender<[u8; 5]>,
}

impl RunnerHandler for RunnerProbe {
    fn serve(&self, held: HeldLink, mut channel: RunnerChannel) -> BoxFuture<'static, ()> {
        let opened = self.opened.clone();
        let received = self.received.clone();
        Box::pin(async move {
            opened.send(held).unwrap();
            channel.writer.write_all(b"command").await.unwrap();
            let mut input = [0; 5];
            if channel.reader.read_exact(&mut input).await.is_ok() {
                received.send(input).unwrap();
            }
        })
    }

    fn diff(
        &self,
        _: Uuid,
        _: RunnerDiffRequest,
    ) -> BoxFuture<'static, Result<FileDiffOutcome, RunnerDiffError>> {
        Box::pin(async { Err(RunnerDiffError::Offline) })
    }
}

async fn check_runner(database: &Harness) {
    let (opened, mut openings) = mpsc::unbounded_channel();
    let (received, mut events) = mpsc::unbounded_channel();
    let server = Server::start(
        database,
        OTHER_REPLICA,
        Some(Arc::new(RunnerProbe { opened, received })),
    )
    .await;
    let grant = server.exchange(database, RUNNER_SANDBOX, RUNNER_LINK.as_u128());
    let mut peer = server.connect(&grant, board("topic/runner")).await;
    let expected = HeldLink {
        link_id: RUNNER_LINK,
        sandbox_id: RUNNER_SANDBOX,
        project_id: PROJECT,
        branch: branch_of(RUNNER_SANDBOX),
    };
    assert_eq!(guarded(openings.recv()).await, Some(expected.clone()));
    let mut first = guarded(peer.runners.recv()).await.unwrap();
    let mut command = [0; 7];
    guarded(first.reader.read_exact(&mut command))
        .await
        .unwrap();
    assert_eq!(&command, b"command");
    guarded(first.writer.write_all(b"event")).await.unwrap();
    assert_eq!(guarded(events.recv()).await, Some(*b"event"));
    let mut reopened = guarded(peer.runners.recv()).await.unwrap();
    assert_eq!(guarded(openings.recv()).await, Some(expected));
    guarded(reopened.reader.read_exact(&mut command))
        .await
        .unwrap();
    assert_eq!(&command, b"command");
    wait_link(
        database,
        RUNNER_SANDBOX,
        "online with runner and status channels",
        |row| row.online && row.checkout_branch.as_deref() == Some("topic/runner"),
    )
    .await;
    guarded(server.listener.shut_down()).await;
    peer.expect_peer_close(CloseCode::GOING_AWAY, "", "shutdown with a runner channel")
        .await;
}
