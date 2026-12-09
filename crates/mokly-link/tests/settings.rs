//! The settings sent by the real HTTP/2 client and server.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::collections::BTreeMap;

use bytes::BytesMut;
use mokly_link::host::{Host, LinkHost};
use mokly_link::machine::{LinkCloser, LinkMachine, Machine};
use mokly_link::socket::Message;
use tokio::sync::mpsc;

use support::recorded_socket::socket_fixture;
use support::{Handler, board, idle_barrier};

const CLIENT_PREFACE: &[u8] = b"PRI * HTTP/2.0\r\n\r\nSM\r\n\r\n";
const MAX_CONCURRENT_STREAMS: u16 = 3;
const INITIAL_WINDOW_SIZE: u16 = 4;
const MAX_HEADER_LIST_SIZE: u16 = 6;

#[tokio::test(start_paused = true)]
async fn both_roles_advertise_the_link_limits_in_settings() {
    let (host_socket, _host_peer, mut host_frames) = socket_fixture();
    let (machine_socket, _machine_peer, mut machine_frames) = socket_fixture();
    let _host = LinkHost.connect(host_socket).await.unwrap();
    let (handler, _) = Handler::echo();
    let _machine =
        tokio::spawn(LinkMachine.serve(machine_socket, handler, board(), LinkCloser::new()));
    idle_barrier().await;

    let settings = first_settings(&mut machine_frames, b"");
    assert_eq!(
        settings.get(&MAX_CONCURRENT_STREAMS),
        Some(&100),
        "machine stream limit"
    );
    assert_eq!(
        settings.get(&INITIAL_WINDOW_SIZE),
        Some(&1_048_576),
        "machine stream window"
    );
    assert_eq!(
        settings.get(&MAX_HEADER_LIST_SIZE),
        Some(&65_536),
        "machine header list limit"
    );

    let settings = first_settings(&mut host_frames, CLIENT_PREFACE);
    assert_eq!(
        settings.get(&INITIAL_WINDOW_SIZE),
        Some(&1_048_576),
        "host stream window"
    );
    assert_eq!(
        settings.get(&MAX_HEADER_LIST_SIZE),
        Some(&65_536),
        "host header list limit"
    );
}

fn first_settings(
    frames: &mut mpsc::UnboundedReceiver<Message>,
    preface: &[u8],
) -> BTreeMap<u16, u32> {
    let mut bytes = BytesMut::new();
    while let Ok(Message::Binary(message)) = frames.try_recv() {
        bytes.extend_from_slice(&message);
    }

    let wire = bytes.strip_prefix(preface).expect("HTTP/2 preface");
    let header = wire.first_chunk::<9>().expect("first HTTP/2 frame header");
    assert_eq!(
        &header[3..],
        &[4, 0, 0, 0, 0, 0],
        "a SETTINGS frame on stream zero"
    );
    let size = u32::from_be_bytes([0, header[0], header[1], header[2]]) as usize;
    let payload = wire.get(9..9 + size).expect("complete SETTINGS payload");
    let (settings, remainder) = payload.as_chunks::<6>();
    assert!(remainder.is_empty(), "complete SETTINGS records");
    settings
        .iter()
        .map(|[a, b, c, d, e, f]| {
            (
                u16::from_be_bytes([*a, *b]),
                u32::from_be_bytes([*c, *d, *e, *f]),
            )
        })
        .collect()
}
