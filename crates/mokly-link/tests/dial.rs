//! Authenticated WebSocket upgrades over loopback TCP.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use base64::{Engine, engine::general_purpose::STANDARD};
use bytes::Bytes;
use futures_util::{SinkExt, StreamExt};
use mokly_link::machine::{DialError, LinkMachine, Machine};
use mokly_link::socket::{self, Message};
use ring::digest::{SHA1_FOR_LEGACY_USE_ONLY, digest};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};

use support::dial_target;

#[tokio::test]
async fn sends_upgrade_headers_and_switches_to_a_working_socket() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let target = dial_target(
        &format!("http://{address}/exchange"),
        &format!("ws://{address}/link%2Fmachine?checkout=main&k=1"),
        "link_token.123",
    );

    let server = async {
        let (mut io, _) = listener.accept().await.unwrap();
        let request = read_upgrade(&mut io).await;
        assert_eq!(
            request.lines().next(),
            Some("GET /link%2Fmachine?checkout=main&k=1 HTTP/1.1")
        );
        for (header, expected) in [
            ("host", address.to_string()),
            ("upgrade", "websocket".into()),
            ("connection", "Upgrade".into()),
            ("sec-websocket-version", "13".into()),
            ("authorization", "Bearer link_token.123".into()),
        ] {
            assert_eq!(field(&request, header), expected, "{header}");
        }
        let key = field(&request, "sec-websocket-key");
        assert_eq!(STANDARD.decode(key).unwrap().len(), 16);
        let material = format!("{key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
        let accept = STANDARD.encode(digest(&SHA1_FOR_LEGACY_USE_ONLY, material.as_bytes()));
        let response = format!(
            "HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: {accept}\r\n\r\n"
        );
        let mut first_packet = response.into_bytes();
        first_packet.extend_from_slice(b"\x82\x04init");
        io.write_all(&first_packet).await.unwrap();
        let mut peer = socket::server(io);
        assert_eq!(
            peer.next().await,
            Some(Ok(Message::Binary(Bytes::from_static(b"from machine"))))
        );
        peer.send(Message::Binary(Bytes::from_static(b"from host")))
            .await
            .unwrap();
    };
    let client = async {
        let mut peer = LinkMachine.dial(&target).await.unwrap();
        assert_eq!(
            peer.next().await,
            Some(Ok(Message::Binary(Bytes::from_static(b"init"))))
        );
        peer.send(Message::Binary(Bytes::from_static(b"from machine")))
            .await
            .unwrap();
        assert_eq!(
            peer.next().await,
            Some(Ok(Message::Binary(Bytes::from_static(b"from host"))))
        );
    };
    tokio::join!(server, client);
}

#[tokio::test]
async fn classifies_upgrade_refusals_and_unavailable_connections() {
    use std::time::Duration;

    for (response, expected) in [
        (
            "401 Unauthorized\r\nContent-Length: 0",
            DialError::TokenRejected,
        ),
        (
            "503 Service Unavailable\r\nRetry-After: 7\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(503),
                retry_after: Some(Duration::from_secs(7)),
            },
        ),
        (
            "429 Too Many Requests\r\nRetry-After: 3\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(429),
                retry_after: Some(Duration::from_secs(3)),
            },
        ),
        (
            "500 Internal Server Error\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(500),
                retry_after: None,
            },
        ),
        (
            "500 Internal Server Error\r\nRetry-After: 7\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(500),
                retry_after: None,
            },
        ),
        (
            "503 Service Unavailable\r\nRetry-After: 0\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(503),
                retry_after: None,
            },
        ),
        (
            "503 Service Unavailable\r\nRetry-After: +7\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(503),
                retry_after: None,
            },
        ),
        (
            "503 Service Unavailable\r\nRetry-After: Fri, 04 Dec 2026 08:00:00 GMT\r\nContent-Length: 0",
            DialError::Unavailable {
                status: Some(503),
                retry_after: None,
            },
        ),
        (
            "101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Accept: wrong",
            DialError::Unavailable {
                status: Some(101),
                retry_after: None,
            },
        ),
        (
            "",
            DialError::Unavailable {
                status: None,
                retry_after: None,
            },
        ),
    ] {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let target = dial_target(
            &format!("http://{address}/exchange"),
            &format!("ws://{address}/"),
            "link_token",
        );
        let server = async {
            let (mut io, _) = listener.accept().await.unwrap();
            read_upgrade(&mut io).await;
            if !response.is_empty() {
                io.write_all(format!("HTTP/1.1 {response}\r\n\r\n").as_bytes())
                    .await
                    .unwrap();
            }
        };
        let (_, outcome) = tokio::join!(server, LinkMachine.dial(&target));
        assert_eq!(outcome.err(), Some(expected), "{response:?}");
    }
}

async fn read_upgrade(stream: &mut TcpStream) -> String {
    let mut header = Vec::new();
    while !header.ends_with(b"\r\n\r\n") {
        header.push(stream.read_u8().await.unwrap());
    }
    String::from_utf8(header).unwrap()
}

fn field<'a>(request: &'a str, name: &str) -> &'a str {
    request
        .lines()
        .filter_map(|line| line.split_once(':'))
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value.trim())
        .unwrap()
}
