//! Route raw HTTP/2 requests by authority and refuse CONNECT streams.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use bytes::Bytes;
use futures_util::{SinkExt, StreamExt};
use http::{Method, Request, StatusCode, Version};
use http_body_util::Empty;
use hyper::client::conn::http2;
use hyper::ext::Protocol;
use hyper_util::rt::{TokioExecutor, TokioIo};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine};
use mokly_link::socket::{self, Message};
use tokio::io::{AsyncReadExt, AsyncWriteExt, duplex, split};
use tokio_util::task::AbortOnDropHandle;

use support::{Handler, board};

#[tokio::test]
async fn selects_authority_without_port_and_refuses_connect_on_all_channels() {
    let (handler, _runner) = Handler::echo();
    let (machine, peer) = duplex(64 * 1024);
    let _machine = AbortOnDropHandle::new(tokio::spawn(LinkMachine.serve(
        socket::client(machine),
        handler,
        board(),
        LinkCloser::new(),
    )));
    let (h2, ws) = duplex(64 * 1024);
    let _bridge = AbortOnDropHandle::new(tokio::spawn(bridge(ws, socket::server(peer))));
    let (mut client, connection) = http2::handshake(TokioExecutor::new(), TokioIo::new(h2))
        .await
        .unwrap();
    let _connection = AbortOnDropHandle::new(tokio::spawn(connection));

    for (method, uri, expected, content_type) in [
        (
            Method::GET,
            "http://other/",
            StatusCode::MISDIRECTED_REQUEST,
            None,
        ),
        (
            Method::GET,
            "/absent",
            StatusCode::MISDIRECTED_REQUEST,
            None,
        ),
        (
            Method::GET,
            "http://serve:80/",
            StatusCode::MISDIRECTED_REQUEST,
            None,
        ),
        (
            Method::CONNECT,
            "serve",
            StatusCode::METHOD_NOT_ALLOWED,
            None,
        ),
        (
            Method::CONNECT,
            "runner",
            StatusCode::METHOD_NOT_ALLOWED,
            None,
        ),
        (
            Method::CONNECT,
            "status",
            StatusCode::METHOD_NOT_ALLOWED,
            None,
        ),
        (Method::POST, "http://SeRvE/other", StatusCode::OK, None),
        (Method::DELETE, "http://RuNnEr/any", StatusCode::OK, None),
        (
            Method::PATCH,
            "http://StAtUs/any",
            StatusCode::OK,
            Some("application/x-ndjson"),
        ),
    ] {
        let request = Request::builder()
            .method(method.clone())
            .uri(uri)
            .version(Version::HTTP_11)
            .body(Empty::<Bytes>::new())
            .unwrap();
        let response = client.send_request(request).await.unwrap();
        assert_eq!(response.status(), expected, "{method} {uri}");
        let actual = response
            .headers()
            .get("content-type")
            .map(|header| header.to_str().unwrap());
        assert_eq!(actual, content_type, "{method} {uri}");
    }

    let request = Request::connect("http://serve/socket")
        .extension(Protocol::from_static("websocket"))
        .version(Version::HTTP_2)
        .body(Empty::<Bytes>::new())
        .unwrap();
    assert_eq!(
        client.send_request(request).await.unwrap().status(),
        StatusCode::METHOD_NOT_ALLOWED
    );
}

async fn bridge(io: tokio::io::DuplexStream, socket: Box<dyn socket::Socket>) {
    let (mut read, mut write) = split(io);
    let (mut send, mut receive) = socket.split();
    let write_socket = async {
        let mut bytes = [0; 16 * 1024];
        loop {
            let size = read.read(&mut bytes).await.unwrap();
            if size == 0
                || send
                    .send(Message::Binary(Bytes::copy_from_slice(&bytes[..size])))
                    .await
                    .is_err()
            {
                break;
            }
        }
    };
    let read_socket = async {
        while let Some(Ok(Message::Binary(bytes))) = receive.next().await {
            if write.write_all(&bytes).await.is_err() {
                break;
            }
        }
    };
    tokio::select! {
        _ = write_socket => {}
        _ = read_socket => {}
    }
}
