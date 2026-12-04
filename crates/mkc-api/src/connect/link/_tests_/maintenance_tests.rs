//! The first maintenance tick writes the heartbeat and runs both sweeps.

#![allow(clippy::unwrap_used)]

use std::net::SocketAddr;
use std::pin::pin;
use std::sync::Arc;

use chrono::{DateTime, Utc};
use tokio::sync::mpsc;
use unimock::{MockFn, Unimock, matching};
use uuid::Uuid;

use super::super::records::LinkRecordsMock;
use super::super::test_support::{REPLICA, address, guarded, now, state};

#[derive(Debug, PartialEq, Eq)]
enum Event {
    Heartbeat(Uuid, SocketAddr, DateTime<Utc>),
    Sweep(DateTime<Utc>, DateTime<Utc>),
    End(DateTime<Utc>),
}

#[tokio::test(start_paused = true)]
async fn first_maintenance_tick_writes_heartbeat_then_sweeps_and_ends() {
    let (events, mut received) = mpsc::unbounded_channel();
    let heartbeat = events.clone();
    let sweep = events.clone();
    let records = Unimock::new((
        LinkRecordsMock::heartbeat
            .some_call(matching!(_, _, _))
            .answers_arc(Arc::new(move |_, id, address, at| {
                heartbeat.send(Event::Heartbeat(id, address, at)).unwrap();
                Ok(())
            })),
        LinkRecordsMock::sweep_stale
            .some_call(matching!(_, _))
            .answers_arc(Arc::new(move |_, cutoff, at| {
                sweep.send(Event::Sweep(cutoff, at)).unwrap();
                Ok(Vec::new())
            })),
        LinkRecordsMock::end_ended
            .some_call(matching!(_))
            .answers_arc(Arc::new(move |_, at| {
                events.send(Event::End(at)).unwrap();
                Ok(Vec::new())
            })),
    ))
    .no_verify_in_drop();
    let state = state(records);
    let mut task = pin!(state.maintain());
    for event in [
        Event::Heartbeat(REPLICA, address(), now()),
        Event::Sweep("2026-12-04T11:58:30Z".parse().unwrap(), now()),
        Event::End(now()),
    ] {
        assert_eq!(
            guarded(async {
                tokio::select! {
                    () = task.as_mut() => None,
                    received = received.recv() => received,
                }
            })
            .await,
            Some(event)
        );
    }
}
