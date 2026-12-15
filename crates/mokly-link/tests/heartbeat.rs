//! The host renews its heartbeat only for replies to outstanding pings.

#![allow(clippy::unwrap_used, clippy::expect_used, clippy::panic)]

mod support;

use std::task::Poll;
use std::time::Duration;

use futures_util::poll;
use mokly_link::host::{Host, HostConnection, LinkHost};
use mokly_link::socket::{Close, CloseCode, LinkEnd, Message};
use tokio::time::{Instant, sleep_until};

use support::recorded_socket::{socket_fixture, take_pings};

#[tokio::test(start_paused = true)]
async fn a_delayed_pong_for_an_older_ping_renews_the_host_deadline() {
    let start = Instant::now();
    let (socket, send, mut receive) = socket_fixture();
    let mut host = LinkHost.connect(socket).await.unwrap();

    sleep_until(start + Duration::from_secs(55)).await;
    let [first, second] = take_pings(&mut receive).try_into().expect("two host pings");
    assert_ne!(first, second, "host ping payloads must be unique");
    let deadline = Instant::now() + Duration::from_secs(60);
    send.send(Message::Pong(first)).unwrap();

    assert_pong_timeout(&mut host, deadline).await;
}

#[tokio::test(start_paused = true)]
async fn a_pong_for_the_newest_ping_renews_the_deadline_and_retires_older_pings() {
    let start = Instant::now();
    let (socket, send, mut receive) = socket_fixture();
    let mut host = LinkHost.connect(socket).await.unwrap();

    sleep_until(start + Duration::from_secs(45)).await;
    let [first] = take_pings(&mut receive).try_into().expect("one host ping");
    send.send(Message::Pong(first)).unwrap();

    sleep_until(start + Duration::from_millis(100_001)).await;
    let [older, previous, newest] = take_pings(&mut receive)
        .try_into()
        .expect("three outstanding pings");
    let deadline = Instant::now() + Duration::from_secs(60);
    send.send(Message::Pong(newest.clone())).unwrap();

    sleep_until(start + Duration::from_secs(110)).await;
    assert_eq!(
        poll!(&mut host.ended),
        Poll::Pending,
        "the newest pong did not renew the deadline"
    );
    for retired in [older, previous, newest] {
        send.send(Message::Pong(retired)).unwrap();
    }

    assert_pong_timeout(&mut host, deadline).await;
}

async fn assert_pong_timeout(host: &mut HostConnection, deadline: Instant) {
    sleep_until(deadline - Duration::from_millis(1)).await;
    assert_eq!(
        poll!(&mut host.ended),
        Poll::Pending,
        "the pong did not renew the deadline"
    );
    sleep_until(deadline + Duration::from_millis(1)).await;
    assert_eq!(
        poll!(&mut host.ended),
        Poll::Ready(LinkEnd::Closed(Close {
            code: CloseCode(4408),
            reason: String::new()
        })),
        "expected close 4408 at the renewed deadline"
    );
}
