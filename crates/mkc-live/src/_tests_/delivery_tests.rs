//! Messages delivered to sockets on one or more replicas.

#![allow(clippy::unwrap_used)]

use std::sync::Arc;
use std::task::Poll;
use std::time::Duration;

use mkc_live_interface::error::Error;
use tokio::time::advance;

use crate::hub::LiveHub;
use crate::memory::MemoryRelay;
use crate::outbound::Outbound;
use crate::test_support::{
    OTHER_PROJECT, PROJECT, USER, client_message, hub, join, notice, notice_message, open,
    poll_receive, presence, receive, resync_message, submit,
};

#[tokio::test(start_paused = true)]
async fn a_notice_reaches_every_socket_of_its_project() {
    let relay = Arc::new(MemoryRelay::default());
    let hub = hub(1, relay.clone(), 8);
    let mut first = open(&hub, PROJECT, USER).await;
    let mut second = open(&hub, PROJECT, USER).await;
    let mut other = open(&hub, OTHER_PROJECT, USER).await;

    join(&mut first).await;
    relay.inject_notice(notice(PROJECT, 17));

    assert_eq!(receive(&mut first).await, notice_message(17));
    assert_eq!(receive(&mut second).await, notice_message(17));
    assert_eq!(poll_receive(&mut other).await, Poll::Pending);
}

#[tokio::test(start_paused = true)]
async fn a_client_event_reaches_local_and_remote_peers_without_an_echo() {
    let relay = Arc::new(MemoryRelay::default());
    let local = hub(1, relay.clone(), 8);
    let remote = hub(2, relay.clone(), 8);
    let mut sender = open(&local, PROJECT, USER).await;
    let mut local_peer = open(&local, PROJECT, USER).await;
    let mut remote_peer = open(&remote, PROJECT, USER).await;
    let mut other_project = open(&remote, OTHER_PROJECT, USER).await;

    join(&mut sender).await;
    advance(Duration::from_millis(50)).await;
    let sender_participant = join(&mut remote_peer).await;
    let local_participant = join(&mut remote_peer).await;
    assert_ne!(sender_participant.connection, local_participant.connection);
    let remote_participant = join(&mut sender).await;
    assert_eq!(join(&mut local_peer).await, remote_participant);

    submit(&mut sender, "emit", 17);
    assert_eq!(poll_receive(&mut local_peer).await, Poll::Pending);
    advance(Duration::from_millis(50)).await;
    assert_eq!(receive(&mut local_peer).await, client_message("emit", 17));
    assert_eq!(receive(&mut remote_peer).await, client_message("emit", 17));

    relay.inject_notice(notice(PROJECT, 21));
    relay.inject_notice(notice(OTHER_PROJECT, 22));
    assert_eq!(receive(&mut sender).await, notice_message(21));
    assert_eq!(receive(&mut local_peer).await, notice_message(21));
    assert_eq!(receive(&mut remote_peer).await, notice_message(21));
    assert_eq!(receive(&mut other_project).await, notice_message(22));
}

#[tokio::test(start_paused = true)]
async fn a_relay_gap_resyncs_every_project_on_each_replica() {
    let relay = Arc::new(MemoryRelay::default());
    let local = hub(1, relay.clone(), 8);
    let remote = hub(2, relay.clone(), 8);
    let mut first = open(&local, PROJECT, USER).await;
    let mut second = open(&local, OTHER_PROJECT, USER).await;
    let mut remote = open(&remote, PROJECT, USER).await;

    relay.inject_gap();

    assert_eq!(receive(&mut first).await, resync_message());
    assert_eq!(receive(&mut second).await, resync_message());
    assert_eq!(receive(&mut remote).await, resync_message());
}

#[tokio::test(start_paused = true)]
async fn a_full_socket_queue_sends_resync_as_soon_as_it_drains() {
    let relay = Arc::new(MemoryRelay::default());
    let hub = hub(1, relay.clone(), 1);
    let mut slow = open(&hub, PROJECT, USER).await;
    let mut fast = open(&hub, PROJECT, USER).await;

    let participant = join(&mut slow).await;

    for sequence in 1..=3 {
        relay.inject_notice(notice(PROJECT, sequence));
        assert_eq!(receive(&mut fast).await, notice_message(sequence));
    }
    assert_eq!(receive(&mut slow).await, notice_message(1));
    assert_eq!(poll_receive(&mut slow).await, Poll::Ready(resync_message()));

    assert_eq!(presence(&mut slow).await, vec![participant]);

    relay.inject_notice(notice(PROJECT, 4));
    assert_eq!(receive(&mut slow).await, notice_message(4));
    assert_eq!(receive(&mut fast).await, notice_message(4));
}

#[tokio::test(start_paused = true)]
async fn shutdown_closes_pending_and_empty_queues_with_1001() {
    let relay = Arc::new(MemoryRelay::default());
    let hub = hub(1, relay.clone(), 1);
    let mut pending = open(&hub, PROJECT, USER).await;
    let mut empty = open(&hub, PROJECT, USER).await;

    join(&mut pending).await;
    relay.inject_notice(notice(PROJECT, 17));
    assert_eq!(receive(&mut empty).await, notice_message(17));
    let relay_finished = hub.shutdown().unwrap();

    assert_eq!(
        poll_receive(&mut pending).await,
        Poll::Ready(Some(Outbound::Close(1001)))
    );
    assert_eq!(
        poll_receive(&mut empty).await,
        Poll::Ready(Some(Outbound::Close(1001)))
    );
    assert_eq!(poll_receive(&mut pending).await, Poll::Ready(None));
    assert!(matches!(
        hub.register(PROJECT, USER, "Reader".into()),
        Err(Error::HubStopped)
    ));
    relay_finished.await.unwrap();
}
