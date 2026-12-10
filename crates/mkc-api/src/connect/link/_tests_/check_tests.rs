//! Close reasons, precedence and recovery from a failed check read.

#![allow(clippy::unwrap_used)]

use std::io;
use std::pin::pin;
use std::sync::Arc;
use std::time::Duration;

use chrono::TimeDelta;
use futures_util::poll;
use mkc_store_interface::error::Error;
use mokly_link::host::HostLinkMock;
use mokly_link::socket::{LinkEnd, Lost};
use tokio::sync::{mpsc, oneshot};
use tokio::time;
use unimock::{MockFn, Unimock, matching};

use super::super::records::LinkRecordsMock;
use super::super::test_support::{LINK, REPLICA, SANDBOX, guarded, now, state};
use super::{HostClose, LinkCheck, verdict};

fn owned() -> LinkCheck {
    LinkCheck {
        replica_id: Some(REPLICA),
        online_changed_at: now(),
        replaced: false,
        ended: false,
    }
}

fn failed_read() -> Error {
    Error::internal(io::Error::other("unavailable"))
}

#[test]
fn link_check_selects_close_reasons_and_keeps_a_failed_read_open() {
    let matching = owned();
    for (label, read, close) in [
        ("read failure", Err(failed_read()), None),
        (
            "missing project",
            Ok(None),
            Some(HostClose::Ended("project deleted".into())),
        ),
        (
            "ended before replaced",
            Ok(Some(LinkCheck {
                ended: true,
                replaced: true,
                ..matching.clone()
            })),
            Some(HostClose::Ended("sandbox ended".into())),
        ),
        (
            "replaced",
            Ok(Some(LinkCheck {
                replaced: true,
                ..matching.clone()
            })),
            Some(HostClose::Replaced("replaced by a newer exchange".into())),
        ),
        (
            "swept",
            Ok(Some(LinkCheck {
                replica_id: None,
                ..matching.clone()
            })),
            Some(HostClose::ShuttingDown),
        ),
        (
            "another replica",
            Ok(Some(LinkCheck {
                replica_id: Some(SANDBOX),
                ..matching.clone()
            })),
            Some(HostClose::ShuttingDown),
        ),
        (
            "newer claim",
            Ok(Some(LinkCheck {
                online_changed_at: now() + TimeDelta::seconds(1),
                ..matching.clone()
            })),
            Some(HostClose::ShuttingDown),
        ),
        ("current claim", Ok(Some(matching)), None),
    ] {
        assert_eq!(verdict(read, REPLICA, Some(now())), close, "{label}");
    }
}

#[derive(Debug, PartialEq, Eq)]
enum Event {
    Checked,
    Closed(HostClose),
}

#[tokio::test(start_paused = true)]
async fn failed_check_does_not_close_and_the_next_tick_checks_again() {
    let (events, mut received) = mpsc::unbounded_channel();
    let first = events.clone();
    let second = events.clone();
    let records = Unimock::new((
        LinkRecordsMock::check
            .next_call(matching!(&LINK))
            .answers_arc(Arc::new(move |_, _| {
                first.send(Event::Checked).unwrap();
                Err(failed_read())
            })),
        LinkRecordsMock::check
            .next_call(matching!(&LINK))
            .answers_arc(Arc::new(move |_, _| {
                second.send(Event::Checked).unwrap();
                Ok(Some(owned()))
            })),
    ));
    let host = Unimock::new(
        HostLinkMock::close
            .each_call(matching!(_))
            .answers_arc(Arc::new(move |_, close| {
                events.send(Event::Closed(close)).unwrap();
            })),
    )
    .no_verify_in_drop();
    let state = state(records);
    let (end_socket, ended) = oneshot::channel();
    let mut watch = pin!(state.watch(LINK, &host, Box::pin(async { ended.await.unwrap() }), now()));
    assert!(poll!(watch.as_mut()).is_pending());

    time::advance(Duration::from_secs(29)).await;
    assert!(poll!(watch.as_mut()).is_pending());
    assert_eq!(received.try_recv(), Err(mpsc::error::TryRecvError::Empty));
    time::advance(Duration::from_secs(1)).await;
    assert_eq!(
        guarded(async {
            tokio::select! {
                _ = watch.as_mut() => None,
                event = received.recv() => event,
            }
        })
        .await,
        Some(Event::Checked)
    );

    time::advance(Duration::from_secs(30)).await;
    assert_eq!(
        guarded(async {
            tokio::select! {
                _ = watch.as_mut() => None,
                event = received.recv() => event,
            }
        })
        .await,
        Some(Event::Checked),
        "the failed check must keep the socket open"
    );
    end_socket.send(LinkEnd::Lost(Lost::Ended)).unwrap();
    assert_eq!(guarded(watch).await, LinkEnd::Lost(Lost::Ended));
    assert_eq!(received.try_recv(), Err(mpsc::error::TryRecvError::Empty));
}
